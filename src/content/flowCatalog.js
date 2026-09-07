export const FLOW_RIGHTS_STATUS=Object.freeze({
  PUBLIC_DOMAIN:"public_domain",
  LICENSED:"licensed",
  OPEN_LICENSE:"open_license"
});

const DISPLAYABLE_RIGHTS=new Set(Object.values(FLOW_RIGHTS_STATUS));

export const FLOW_WORKS=Object.freeze([
  Object.freeze({
    id:"G905-9002094",
    roomId:"flow-g905-9002094",
    title:"운수 좋은 날",
    author:"현진건",
    year:"1924",
    rights:Object.freeze({
      status:FLOW_RIGHTS_STATUS.PUBLIC_DOMAIN,
      label:"만료저작물 · 자유이용",
      holder:"한국저작권위원회 공유마당",
      sourceId:"G905-9002094",
      sourceUrl:"https://gongu.copyright.or.kr/gongu/wrt/wrt/view.do?menuNo=200019&wrtSn=9002094",
      textDisplayAllowed:true,
      audioPublishingAllowed:true,
      attribution:"현진건, 「운수 좋은 날」 · 한국저작권위원회 공유마당 G905-9002094",
      note:"공유마당에서 만료저작물로 제공하는 원문을 기준으로 하며 현대 출판사의 표지·편집·해설은 포함하지 않습니다."
    }),
    lines:Object.freeze([
      "새침하게 흐린 품이 눈이 올 듯하더니 눈은 아니 오고 얼다가 만 비가 추적추적 내리었다.",
      "이날이야말로 동소문 안에서 인력거꾼 노릇을 하는 김 첨지에게는 오래간만에도 닥친 운수 좋은 날이었다.",
      "문안에 들어간답시는 앞집 마나님을 전찻길까지 모셔다 드린 것을 비롯으로, 행여나 손님이 있을까 하고 정류장에서 어정어정하였다.",
      "내리는 사람 하나하나에게 거의 비는 듯한 눈결을 보내고 있다가 마침내 교원인 듯한 양복장이를 동광학교까지 태워다 주기로 되었다.",
      "첫번에 삼십 전, 둘째 번에 오십 전. 아침 댓바람에 그리 흔치 않은 일이었다.",
      "그야말로 재수가 옴붙어서 근 열흘 동안 돈 구경도 못한 김 첨지는 십 전짜리 백통화가 손바닥에 떨어질 제 거의 눈물을 흘릴 만큼 기뻤었다.",
      "더구나 이날 이때에 이 팔십 전이라는 돈이 그에게 얼마나 유용한지 몰랐다.",
      "컬컬한 목에 모주 한 잔도 적실 수 있거니와, 그보다도 앓는 아내에게 설렁탕 한 그릇도 사다 줄 수 있음이다.",
      "그의 아내가 기침으로 쿨럭거리기는 벌써 달포가 넘었다.",
      "조밥도 굶기를 먹다시피 하는 형편이니 물론 약 한 첩 써 본 일이 없다."
    ])
  })
]);

export function canDisplayFlowText(work){
  return Boolean(
    work&&
    DISPLAYABLE_RIGHTS.has(work.rights?.status)&&
    work.rights?.textDisplayAllowed===true&&
    typeof work.rights?.sourceUrl==="string"&&
    work.rights.sourceUrl.startsWith("https://")&&
    Array.isArray(work.lines)&&
    work.lines.length>0
  );
}

export function canPublishFlowAudio(work){
  return canDisplayFlowText(work)&&work.rights?.audioPublishingAllowed===true;
}

export const DEFAULT_FLOW_WORK=FLOW_WORKS[0];
