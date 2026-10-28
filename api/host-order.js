import {randomBytes} from "node:crypto";
import {createClient} from "@supabase/supabase-js";

const HOST_PASS_AMOUNT=19900;
const HOST_PASS_CODE="host_30d";

function isMissingBillingSchema(error){
  return error?.code==="42P01"||error?.code==="PGRST205"||/host_entitlements|payment_orders/i.test(error?.message||"");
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

export default async function handler(request,response){
  if(request.method!=="POST")return json(response,405,{error:"METHOD_NOT_ALLOWED"});

  const supabaseUrl=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
  const serviceRoleKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
  const clientKey=process.env.TOSS_PAYMENTS_CLIENT_KEY||process.env.VITE_TOSS_PAYMENTS_CLIENT_KEY;
  if(!supabaseUrl||!serviceRoleKey)return json(response,503,{error:"BILLING_DATABASE_NOT_CONFIGURED"});
  if(!clientKey)return json(response,503,{error:"PAYMENT_NOT_CONFIGURED"});

  const token=bearerToken(request);
  if(!token)return json(response,401,{error:"AUTH_REQUIRED"});
  const admin=createClient(supabaseUrl,serviceRoleKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:userError}=await admin.auth.getUser(token);
  if(userError||!user||user.is_anonymous)return json(response,401,{error:"AUTH_REQUIRED"});

  const {data:entitlement,error:entitlementError}=await admin
    .from("host_entitlements")
    .select("valid_until")
    .eq("user_id",user.id)
    .maybeSingle();
  if(entitlementError&&isMissingBillingSchema(entitlementError))return json(response,503,{error:"BILLING_DATABASE_NOT_CONFIGURED"});
  if(entitlementError)return json(response,500,{error:"ENTITLEMENT_LOOKUP_FAILED"});
  if(entitlement?.valid_until&&new Date(entitlement.valid_until)>new Date()){
    return json(response,200,{active:true,validUntil:entitlement.valid_until});
  }

  const orderId=`HOST${randomBytes(18).toString("hex")}`;
  const {error:insertError}=await admin.from("payment_orders").insert({
    order_id:orderId,
    user_id:user.id,
    product_code:HOST_PASS_CODE,
    amount:HOST_PASS_AMOUNT,
    status:"pending"
  });
  if(insertError){
    if(isMissingBillingSchema(insertError))return json(response,503,{error:"BILLING_DATABASE_NOT_CONFIGURED"});
    return json(response,500,{error:"ORDER_CREATE_FAILED"});
  }

  const nickname=String(user.user_metadata?.nickname||user.email?.split("@")[0]||"쪽GO 모임장").slice(0,80);
  return json(response,200,{
    active:false,
    clientKey,
    customerKey:user.id,
    customerName:nickname,
    orderId,
    orderName:"쪽GO HOST 30일 이용권",
    amount:HOST_PASS_AMOUNT
  });
}
