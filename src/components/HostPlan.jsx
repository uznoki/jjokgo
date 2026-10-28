import {useEffect,useState} from "react";
import {BadgeCheck,Check,ChevronRight,Mic2,ShieldCheck,Users} from "lucide-react";
import {clearPaymentResult,confirmHostPass,fetchHostAccess,HOST_PASS_DAYS,HOST_PASS_PRICE,paymentResultFromUrl,startHostPassCheckout} from "../services/billing";

const money=value=>new Intl.NumberFormat("ko-KR").format(value);

function paymentMessage(error){
  const code=String(error?.message||"");
  if(code==="AUTH_REQUIRED")return "로그인한 뒤 HOST 이용권을 구매할 수 있어요.";
  if(code==="PAYMENT_NOT_CONFIGURED")return "결제 상점 연결을 마치면 바로 판매를 시작할 수 있어요.";
  if(code==="BILLING_DATABASE_NOT_CONFIGURED")return "결제 데이터베이스 설정이 아직 적용되지 않았어요.";
  if(code==="INVALID_PAYMENT_RESULT")return "결제 결과를 확인할 수 없어요. 결제 내역에서 다시 확인해주세요.";
  if(code==="PAYMENT_AMOUNT_MISMATCH")return "결제 금액이 일치하지 않아 승인을 중단했어요.";
  return "결제를 마치지 못했어요. 결제되지 않았다면 다시 시도해주세요.";
}

export function HostPlan({session,onLogin,onBack}){
  const [access,setAccess]=useState({active:false,validUntil:null,plan:"free"});
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [complete,setComplete]=useState(false);

  useEffect(()=>{
    let active=true;
    if(!session)return()=>{active=false};
    fetchHostAccess(session.user.id)
      .then(value=>{if(active)setAccess(value)})
      .catch(()=>{if(active)setMessage("이용권 상태를 확인하지 못했어요.")});
    return()=>{active=false};
  },[session?.user?.id]);

  useEffect(()=>{
    const result=paymentResultFromUrl();
    if(!result||result.state!=="success"||!session)return;
    if(!result.paymentKey||!result.orderId||!Number.isFinite(result.amount)){
      setMessage("결제 결과가 올바르지 않아요.");
      clearPaymentResult();
      return;
    }
    setBusy(true);
    confirmHostPass(result)
      .then(async()=>{
        const next=await fetchHostAccess(session.user.id);
        setAccess(next);setComplete(true);setMessage("쪽GO HOST 이용권이 시작됐어요.");
      })
      .catch(error=>setMessage(paymentMessage(error)))
      .finally(()=>{setBusy(false);clearPaymentResult()});
  },[session?.user?.id]);

  useEffect(()=>{
    const result=paymentResultFromUrl();
    if(result?.state!=="fail")return;
    setMessage(result.code==="PAY_PROCESS_CANCELED"?"결제를 취소했어요. 비용은 청구되지 않았습니다.":"결제가 완료되지 않았어요. 다시 시도할 수 있습니다.");
    clearPaymentResult();
  },[]);

  async function checkout(){
    if(!session)return onLogin();
    setBusy(true);setMessage("");
    try{
      const result=await startHostPassCheckout(session);
      if(result.active){
        const next=await fetchHostAccess(session.user.id);
        setAccess(next);setMessage("이미 사용 중인 HOST 이용권이 있어요.");
      }
    }catch(error){
      if(error?.code==="USER_CANCEL")setMessage("결제를 취소했어요. 비용은 청구되지 않았습니다.");
      else setMessage(paymentMessage(error));
    }finally{setBusy(false)}
  }

  const expires=access.validUntil?new Intl.DateTimeFormat("ko-KR",{year:"numeric",month:"long",day:"numeric"}).format(new Date(access.validUntil)):"";
  return <section className="hostPlan">
    <button type="button" className="back" onClick={onBack}>‹ 홈으로</button>
    <div className="hostPlanHero">
      <small>JJOKGO HOST</small>
      <h1>읽는 사람에서,<br/>모임을 만드는 사람으로.</h1>
      <p>참여자는 계속 무료입니다. HOST는 읽기방을 운영하고 사람들의 낭독을 이어주는 모임장 이용권이에요.</p>
    </div>
    <div className="hostPlanGrid">
      <article className="hostPlanFree">
        <small>FREE</small><h2>참여자</h2><strong>0원</strong>
        <ul><li><Check/>초대받은 PAGE 방 참여</li><li><Check/>FLOW 작품 읽기</li><li><Check/>첫 PAGE 방 1개 만들기</li><li><Check/>개인 독서 기록과 스탬프</li></ul>
      </article>
      <article className="hostPlanPaid">
        <span className="hostPlanBadge">FOR CLUB HOSTS</span><small>HOST PASS</small><h2>모임장 30일 이용권</h2>
        <div className="hostPlanPrice"><strong>{money(HOST_PASS_PRICE)}</strong><span>원 / {HOST_PASS_DAYS}일</span></div>
        <ul><li><Users/>여러 PAGE 읽기방 운영</li><li><Mic2/>모임 일정과 LIVE 낭독 관리</li><li><ShieldCheck/>초대 링크와 방 설정 관리</li><li><BadgeCheck/>앞으로 추가되는 HOST 기능 포함</li></ul>
        {access.active?<div className="hostPlanActive"><BadgeCheck/><span><b>HOST 이용 중</b><small>{expires}까지</small></span></div>:<button type="button" className="hostCheckout" onClick={checkout} disabled={busy}>{busy?"결제 확인 중…":session?`${money(HOST_PASS_PRICE)}원 결제하고 시작`:`로그인하고 HOST 시작`}<ChevronRight/></button>}
        <p className="hostPlanTerms">1회 결제 상품이며 자동으로 갱신되지 않습니다. 결제 전 이용 기간과 환불 안내를 확인해주세요.</p>
      </article>
    </div>
    {(message||complete)&&<div className={`hostPlanMessage ${complete?"success":""}`} role="status">{message}</div>}
    <div className="hostPlanTrust"><ShieldCheck/><span><b>안전한 결제</b><small>카드 정보는 쪽GO가 저장하지 않고 토스페이먼츠 결제창에서 처리합니다.</small></span></div>
  </section>;
}
