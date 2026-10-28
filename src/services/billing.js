import {loadTossPayments} from "@tosspayments/tosspayments-sdk";
import {supabase} from "../supabase";

export const HOST_PASS_PRICE=19900;
export const HOST_PASS_DAYS=30;

async function authorizedRequest(url,options={}){
  const {data:{session}}=await supabase.auth.getSession();
  if(!session?.access_token)throw new Error("AUTH_REQUIRED");
  const response=await fetch(url,{
    ...options,
    headers:{
      "Content-Type":"application/json",
      Authorization:`Bearer ${session.access_token}`,
      ...(options.headers||{})
    }
  });
  const body=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(body.error||"PAYMENT_REQUEST_FAILED");
  return body;
}

export async function fetchHostAccess(userId){
  if(!userId)return {active:false,validUntil:null,plan:"free"};
  const {data,error}=await supabase
    .from("host_entitlements")
    .select("plan,valid_until")
    .eq("user_id",userId)
    .maybeSingle();
  if(error){
    if(error.code==="42P01"||String(error.message||"").includes("host_entitlements")){
      return {active:false,validUntil:null,plan:"free",notConfigured:true};
    }
    throw error;
  }
  const active=Boolean(data?.valid_until&&new Date(data.valid_until)>new Date());
  return {active,validUntil:data?.valid_until||null,plan:active?(data?.plan||"host_30d"):"free"};
}

export async function startHostPassCheckout(session){
  const order=await authorizedRequest("/api/host-order",{method:"POST",body:"{}"});
  if(order.active)return order;
  const tossPayments=await loadTossPayments(order.clientKey);
  const payment=tossPayments.payment({customerKey:order.customerKey});
  await payment.requestPayment({
    method:"CARD",
    amount:{currency:"KRW",value:order.amount},
    orderId:order.orderId,
    orderName:order.orderName,
    customerEmail:session.user.email||undefined,
    customerName:order.customerName,
    successUrl:`${window.location.origin}/?checkout=success`,
    failUrl:`${window.location.origin}/?checkout=fail`,
    card:{useEscrow:false,flowMode:"DEFAULT",useCardPoint:false,useAppCardOnly:false}
  });
  return order;
}

export function paymentResultFromUrl(){
  const params=new URLSearchParams(window.location.search);
  const state=params.get("checkout");
  if(!state)return null;
  return {
    state,
    paymentKey:params.get("paymentKey"),
    orderId:params.get("orderId"),
    amount:Number(params.get("amount")),
    code:params.get("code"),
    message:params.get("message")
  };
}

export async function confirmHostPass(result){
  return authorizedRequest("/api/host-confirm",{
    method:"POST",
    body:JSON.stringify({paymentKey:result.paymentKey,orderId:result.orderId,amount:result.amount})
  });
}

export function clearPaymentResult(){
  const url=new URL(window.location.href);
  ["checkout","paymentKey","orderId","amount","code","message","paymentType"].forEach(key=>url.searchParams.delete(key));
  window.history.replaceState({},"",`${url.pathname}${url.search}${url.hash}`);
}
