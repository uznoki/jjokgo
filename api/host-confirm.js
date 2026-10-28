import {createClient} from "@supabase/supabase-js";

const HOST_PASS_AMOUNT=19900;
const HOST_PASS_CODE="host_30d";

function isMissingBillingSchema(error){
  return error?.code==="42P01"||error?.code==="PGRST205"||/host_entitlements|payment_orders|activate_host_pass/i.test(error?.message||"");
}

function json(response,status,body){
  response.status(status).setHeader("Content-Type","application/json");
  response.setHeader("Cache-Control","no-store");
  response.setHeader("X-Content-Type-Options","nosniff");
  response.end(JSON.stringify(body));
}

function bearerToken(request){
  const authorization=String(request.headers.authorization||"");
  if(authorization.length>8192)return "";
  return authorization.startsWith("Bearer ")?authorization.slice(7):"";
}

async function tossRequest(path,secretKey,options={}){
  return fetch(`https://api.tosspayments.com/v1${path}`,{
    ...options,
    headers:{
      "Content-Type":"application/json",
      Authorization:`Basic ${Buffer.from(`${secretKey}:`).toString("base64")}`,
      ...(options.headers||{})
    }
  });
}

function verifiedPayment(payment,order){
  return payment?.status==="DONE"&&payment.orderId===order.order_id&&Number(payment.totalAmount)===order.amount;
}

export default async function handler(request,response){
  if(request.method!=="POST")return json(response,405,{error:"METHOD_NOT_ALLOWED"});

  const supabaseUrl=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
  const serviceRoleKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
  const secretKey=process.env.TOSS_PAYMENTS_SECRET_KEY;
  if(!supabaseUrl||!serviceRoleKey)return json(response,503,{error:"BILLING_DATABASE_NOT_CONFIGURED"});
  if(!secretKey)return json(response,503,{error:"PAYMENT_NOT_CONFIGURED"});

  const token=bearerToken(request);
  if(!token)return json(response,401,{error:"AUTH_REQUIRED"});
  const admin=createClient(supabaseUrl,serviceRoleKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:userError}=await admin.auth.getUser(token);
  if(userError||!user||user.is_anonymous)return json(response,401,{error:"AUTH_REQUIRED"});

  const paymentKey=String(request.body?.paymentKey||"").slice(0,300);
  const orderId=String(request.body?.orderId||"").slice(0,100);
  const amount=Number(request.body?.amount);
  if(!paymentKey||!orderId||!Number.isInteger(amount)||amount<1)return json(response,400,{error:"INVALID_PAYMENT_RESULT"});

  const {data:order,error:orderError}=await admin
    .from("payment_orders")
    .select("order_id,user_id,product_code,amount,status,payment_key")
    .eq("order_id",orderId)
    .eq("user_id",user.id)
    .maybeSingle();
  if(isMissingBillingSchema(orderError))return json(response,503,{error:"BILLING_DATABASE_NOT_CONFIGURED"});
  if(orderError||!order)return json(response,404,{error:"ORDER_NOT_FOUND"});
  if(order.amount!==HOST_PASS_AMOUNT||order.product_code!==HOST_PASS_CODE||amount!==order.amount){
    return json(response,400,{error:"PAYMENT_AMOUNT_MISMATCH"});
  }

  let payment=null;
  if(order.status==="paid"){
    const {data:entitlement}=await admin.from("host_entitlements").select("valid_until").eq("user_id",user.id).maybeSingle();
    return json(response,200,{paid:true,validUntil:entitlement?.valid_until||null});
  }

  const confirmResponse=await tossRequest("/payments/confirm",secretKey,{
    method:"POST",
    body:JSON.stringify({paymentKey,orderId,amount})
  });
  payment=await confirmResponse.json().catch(()=>({}));

  if(!confirmResponse.ok&&payment?.code==="ALREADY_PROCESSED_PAYMENT"){
    const lookupResponse=await tossRequest(`/payments/${encodeURIComponent(paymentKey)}`,secretKey);
    payment=await lookupResponse.json().catch(()=>({}));
    if(!lookupResponse.ok)return json(response,502,{error:"PAYMENT_VERIFICATION_FAILED"});
  }else if(!confirmResponse.ok){
    await admin.from("payment_orders").update({status:"failed",failure_code:payment?.code||"CONFIRM_FAILED"}).eq("order_id",orderId);
    return json(response,400,{error:payment?.code||"PAYMENT_CONFIRM_FAILED"});
  }

  if(!verifiedPayment(payment,order))return json(response,400,{error:"PAYMENT_VERIFICATION_FAILED"});

  const {data:entitlement,error:entitlementError}=await admin.rpc("activate_host_pass",{
    p_user_id:user.id,
    p_order_id:orderId,
    p_payment_key:paymentKey
  });
  if(isMissingBillingSchema(entitlementError))return json(response,503,{error:"BILLING_DATABASE_NOT_CONFIGURED"});
  if(entitlementError)return json(response,500,{error:"ENTITLEMENT_ACTIVATION_FAILED"});
  const validUntil=Array.isArray(entitlement)?entitlement[0]?.valid_until:entitlement?.valid_until;
  return json(response,200,{paid:true,validUntil:validUntil||null});
}
