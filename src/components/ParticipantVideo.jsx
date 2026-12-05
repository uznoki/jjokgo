import {useEffect,useRef} from "react";

export function ParticipantVideo({stream,muted=false,label}){
  const ref=useRef(null);
  useEffect(()=>{
    const element=ref.current;
    if(!element)return;
    element.srcObject=stream||null;
    element.play().catch(()=>{});
    return ()=>{element.srcObject=null};
  },[stream]);
  return <video ref={ref} autoPlay playsInline muted={muted} aria-label={label}/>;
}
