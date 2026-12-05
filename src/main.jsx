import React,{useEffect,useRef,useState}from"react";
import{Home,Users,Mic,BookOpen,UserRound,Lock,ChevronRight,LogOut,Mail,KeyRound,Camera,Pencil,Save,X,Clock3,BadgeCheck}from"lucide-react";
import{supabase}from"./supabase";
import{LiveRoom}from"./components/LiveRoom";
import{CreateRoom,Rooms}from"./components/Rooms";
import{Library}from"./components/Library";
import{GuestJoin}from"./components/GuestJoin";
import{BrandWordmark}from"./components/BrandWordmark";
import{ScheduleManager}from"./components/ScheduleManager";
import{FlowReader,ReadingModes}from"./components/FlowReader";
import{StampBook}from"./components/StampBook";
import{HostPlan}from"./components/HostPlan";
import{fetchJoinedReadingRooms,normalizeInviteCode}from"./services/readingRooms";
import{fetchReadingSchedules}from"./services/readingSchedules";
import{readReadingProgress}from"./services/readingProgress";
import"./style.css";
import"./calm.css";
import"./magazine.css";
function inviteFromUrl(){
  return normalizeInviteCode(new URLSearchParams(window.location.search).get("invite"));
}

function initialView(inviteCode){
  const params=new URLSearchParams(window.location.search);
  const flowCode=params.get("flow");
  if(inviteCode)return "guest";
  if(params.get("checkout"))return "pricing";
  if(flowCode==="G9059002094")return "flow";
  return "home";
}

function clearInviteFromUrl(){
  const url=new URL(window.location.href);
  url.searchParams.delete("invite");
  window.history.replaceState({},"",`${url.pathname}${url.search}${url.hash}`);
}

function sessionRestoreWithTimeout(){
  const restore=supabase.auth.getSession();
  const timeout=new Promise(resolve=>setTimeout(()=>resolve({data:{session:null},timedOut:true}),4500));
  return Promise.race([restore,timeout]);
}

export function App(){
  const [inviteCode]=useState(inviteFromUrl);
  const [v,setV]=useState(()=>initialView(inviteCode));
  const [room,setRoom]=useState(null);
  const [session,setSession]=useState(null);
  const [loading,setLoading]=useState(true);

  useEffect(()=>{
    let active=true;
    sessionRestoreWithTimeout()
      .then(({data,timedOut})=>{
        if(active)setSession(data.session);
        if(timedOut)console.warn("Session restore timed out; continuing signed out while auth listener remains active.");
      })
      .catch(error=>console.error("Session restore failed",error))
      .finally(()=>{
        if(active)setLoading(false);
      });
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,nextSession)=>{
      if(active)setSession(nextSession);
    });
    return ()=>{
      active=false;
      subscription.unsubscribe();
    };
  },[]);

  useEffect(()=>{
    window.scrollTo({top:0,left:0,behavior:"auto"});
  },[v]);

  const isGuest=Boolean(session?.user?.is_anonymous);
  const openAuth=()=>setV("auth");
  const openRooms=()=>setV(session?"rooms":"auth");
  const openModes=()=>setV("modes");
  const openLibrary=()=>setV(session&&!isGuest?"library":"auth");
  const cancelGuest=()=>{
    clearInviteFromUrl();
    setV("home");
  };
  const finishGuest=({session:guestSession,room:joinedRoom})=>{
    clearInviteFromUrl();
    setSession(guestSession);
    setRoom(joinedRoom);
    setV("room");
  };
  const openRoom=nextRoom=>{
    setRoom(nextRoom);
    setV("room");
  };
  const accountView=session?(isGuest?"rooms":"my"):"auth";

  return <div className={`app view-${v}`}>
    <div className="readingBanner"><span>JJOKGO — LIVE READING JOURNAL</span><b>ONE PAGE AT A TIME</b></div>
    <main>
      <header>
        <button className="brand" onClick={()=>setV("home")} aria-label="쪽GO 홈으로">
          <BrandWordmark/>
        </button>
        <div className="mastNav" role="navigation" data-active={v==="home"?"journal":v==="library"?"library":["modes","flow","rooms","createRoom","room","guest"].includes(v)?"rooms":"none"} aria-label="주요 메뉴">
          <button className={v==="home"?"active":""} aria-current={v==="home"?"page":undefined} onClick={()=>setV("home")}><span>JOURNAL</span><b>홈</b></button>
          <button className={["modes","flow","rooms","createRoom","room","guest"].includes(v)?"active":""} aria-current={["modes","flow","rooms","createRoom","room","guest"].includes(v)?"page":undefined} onClick={openModes}><span>LIVE</span><b>읽기방</b></button>
          <button className={v==="library"?"active":""} aria-current={v==="library"?"page":undefined} onClick={openLibrary}><span>LIBRARY</span><b>내 서재</b></button>
        </div>
        <button className="headAccount" onClick={()=>setV(accountView)}>
          <UserRound/>{isGuest?"게스트":session?"MY":"로그인"}
        </button>
      </header>
      {loading?<div className="loading" role="status" aria-live="polite">쪽GO 불러오는 중…</div>:<>
        {v==="guest"&&inviteCode&&<GuestJoin inviteCode={inviteCode} session={session} onJoined={finishGuest} onCancel={cancelGuest}/>}
        {v==="home"&&<HomeP setV={setV} session={session} openAuth={openAuth}/>}
        {v==="modes"&&<ReadingModes onBack={()=>setV("home")} onFlow={()=>setV("flow")} onPage={openRooms}/>}
        {v==="flow"&&<FlowReader session={session} onBack={openModes}/>}
        {v==="createRoom"&&!isGuest&&<CreateRoom setV={setV} session={session}/>}
        {v==="rooms"&&<Rooms setV={setV} open={openRoom} session={session} openAuth={openAuth}/>}
        {v==="room"&&<LiveRoom room={room} setView={setV} session={session}/>}
        {v==="library"&&session&&!isGuest&&<Library session={session} openRoom={openRoom}/>}
        {v==="my"&&(session&&!isGuest?<My session={session} setV={setV} openRoom={openRoom}/>:<Auth setV={setV}/>)}
        {v==="pricing"&&<HostPlan session={session&&!isGuest?session:null} onLogin={openAuth} onBack={()=>setV("home")}/>}
        {v==="auth"&&<Auth setV={setV}/>}
      </>}
    </main>
    {v!=="auth"&&v!=="guest"&&<div className="mobileNavigation">
      <nav className="mobileDock" aria-label="주요 메뉴">
        <N i={<Home/>} t="홈" f={()=>setV("home")} active={v==="home"}/>
        <N i={<Users/>} t="읽기방" f={openModes} active={["modes","flow","rooms","createRoom","room"].includes(v)}/>
        <N i={<BookOpen/>} t="내 서재" f={openLibrary} active={v==="library"}/>
        <N i={<UserRound/>} t="MY" f={()=>setV(accountView)} active={["my","auth"].includes(v)}/>
      </nav>
      <button className={`mobileLiveAction ${["modes","flow","room"].includes(v)?"active":""}`} aria-label="LIVE 읽기 시작" onClick={openModes}><Mic/><small>LIVE 시작</small></button>
    </div>}
    <footer className="desktopFooter">
      <span>© 2026 JJOKGO</span>
      <div>
        <button onClick={()=>setV("home")}>JOURNAL</button>
        <button onClick={openModes}>LIVE ROOMS</button>
        <button onClick={openLibrary}>LIBRARY</button>
        <button onClick={()=>setV("pricing")}>HOST</button>
      </div>
      <b>READ TOGETHER, ONE PAGE AT A TIME.</b>
    </footer>
  </div>;
}
const N=({i,t,f,active=false,disabled=false})=><button className={active?"active":""} onClick={f} disabled={disabled} aria-current={active?"page":undefined}>{i}<small>{t}</small></button>;
function Auth({setV}){const[mode,setMode]=useState("login"),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[nickname,setNickname]=useState(""),[busy,setBusy]=useState(false),[msg,setMsg]=useState("");
async function submit(e){e.preventDefault();setBusy(true);setMsg("");try{if(mode==="signup"){const cleanNickname=nickname.trim();const{data,error}=await supabase.auth.signUp({email:email.trim(),password,options:{data:{nickname:cleanNickname},emailRedirectTo:window.location.origin}});if(error)throw error;if(data.session){setMsg("가입 완료! 로그인되었습니다.");setTimeout(()=>setV("my"),600)}else setMsg("가입 완료! 이메일로 보낸 인증 링크를 눌러주세요.")}else{const{error}=await supabase.auth.signInWithPassword({email:email.trim(),password});if(error)throw error;setV("my")}}catch(err){setMsg(translateAuthError(err.message))}finally{setBusy(false)}}
return <section className="auth"><button className="back" onClick={()=>setV("home")}>‹ 홈으로</button><h1>{mode==="login"?"다시 만나 반가워요":"쪽GO를 시작해요"}</h1><p>{mode==="login"?"로그인하고 함께 읽던 책을 이어가세요.":"한 쪽씩, 함께 읽는 계정을 만들어보세요."}</p><div className="authTabs"><button type="button" className={mode==="login"?"active":""} onClick={()=>{setMode("login");setMsg("")}}>로그인</button><button type="button" className={mode==="signup"?"active":""} onClick={()=>{setMode("signup");setMsg("")}}>회원가입</button></div><form onSubmit={submit}>{mode==="signup"&&<label>닉네임<input required maxLength="30" autoComplete="nickname" value={nickname} onChange={e=>setNickname(e.target.value)} placeholder="쪽GO에서 사용할 이름"/></label>}<label><Mail/> 이메일<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com"/></label><label><KeyRound/> 비밀번호<input required minLength="6" autoComplete={mode==="login"?"current-password":"new-password"} type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="6자 이상"/></label><button className="wide" disabled={busy}>{busy?"처리 중…":mode==="login"?"로그인":"회원가입"}</button></form>{msg&&<div className="authMsg" role="status">{msg}</div>}<small className="authNote">회원가입 시 입력한 이메일로 인증 메일이 발송됩니다.</small></section>}
function translateAuthError(m=""){if(m.includes("Invalid login credentials"))return"이메일 또는 비밀번호를 확인해주세요.";if(m.includes("already registered"))return"이미 가입된 이메일이에요.";if(m.includes("Password should"))return"비밀번호는 6자 이상으로 입력해주세요.";if(m.toLowerCase().includes("email rate limit"))return"인증 메일 요청이 잠시 많아요. 초대 링크가 있다면 게스트로 바로 입장할 수 있어요.";return"로그인 처리 중 문제가 생겼어요. 잠시 후 다시 시도해주세요."}
function HomeP({setV,session,openAuth}){
  const openRooms=()=>session?setV("rooms"):openAuth();
  return <>
    <section className="hero">
      <div>
        <small className="heroEyebrow">READ TOGETHER</small>
        <h1>한 쪽씩,<br/>함께 GO.</h1>
        <p>같은 책을 펼치고 서로의 목소리를 들으며,<br/>오늘의 한 쪽을 함께 읽어요.</p>
      </div>
    </section>
    <HomeStart session={session} setV={setV} openRooms={openRooms}/>
    {!session&&<button className="welcome" onClick={openAuth}><UserRound/><span><b>내 독서 기록을 이어가세요</b><small>로그인하면 읽기방과 기록을 안전하게 보관할 수 있어요.</small></span><ChevronRight/></button>}
    <section className="homeFormatStrip" aria-label="쪽GO 읽기 방식">
      <button type="button" onClick={()=>setV("flow")}><b>FLOW</b><span>화면의 문장을 따라 읽기</span><ChevronRight/></button>
      <button type="button" onClick={openRooms}><b>PAGE</b><span>각자의 책과 LIVE 음성으로 읽기</span><ChevronRight/></button>
    </section>
    {session&&<HomeReadingPulse session={session} onOpenMy={()=>setV("my")}/>}
    <HostRevenueCta onOpen={()=>setV("pricing")}/>
    <RecommendedBook onFlow={()=>setV("flow")}/>
  </>;
}
function HostRevenueCta({onOpen}){
  return <button type="button" className="hostRevenueCta" onClick={onOpen}>
    <span><small>FOR READING CLUB HOSTS</small><b>읽기 모임을 운영하고 있나요?</b><em>쪽GO HOST · 30일 19,900원</em></span>
    <span><BadgeCheck/><b>HOST 시작하기</b><ChevronRight/></span>
  </button>;
}

function nextScheduleLabel(schedules){
  const now=new Date();
  let best=null;
  for(const schedule of schedules.filter(item=>item.is_active)){
    for(let offset=0;offset<=7;offset+=1){
      const date=new Date(now);
      date.setDate(now.getDate()+offset);
      const weekday=(date.getDay()+6)%7;
      if(!Array.isArray(schedule.weekdays)||!schedule.weekdays.includes(weekday))continue;
      const [hours,minutes]=String(schedule.start_time||"00:00").split(":").map(Number);
      date.setHours(hours,minutes,0,0);
      if(date<now)continue;
      if(!best||date<best.date)best={schedule,date,offset};
      break;
    }
  }
  if(!best)return null;
  const day=best.offset===0?"오늘":best.offset===1?"내일":`${best.date.getMonth()+1}월 ${best.date.getDate()}일`;
  return {...best.schedule,day};
}

function HomeStart({session,setV,openRooms}){
  const[schedules,setSchedules]=useState([]);
  const[loading,setLoading]=useState(Boolean(session));
  useEffect(()=>{
    let active=true;
    if(!session){setSchedules([]);setLoading(false);return()=>{active=false}};
    setLoading(true);
    fetchReadingSchedules(session.user.id)
      .then(data=>{if(active)setSchedules(data)})
      .catch(error=>{console.error("Home start schedule load failed",error);if(active)setSchedules([])})
      .finally(()=>{if(active)setLoading(false)});
    return()=>{active=false};
  },[session?.user?.id]);
  const next=nextScheduleLabel(schedules);
  return <section className="homeStart" aria-labelledby="home-start-title">
    <div className="homeStartMeta"><small>START HERE</small><b id="home-start-title">오늘, 어떻게 읽을까요?</b></div>
    <div className="homeStartStatus" aria-live="polite">
      <Clock3/>
      <span><small>{loading?"일정 확인 중":next?`${next.day} · ${next.start_time}`:"NEXT READING"}</small><b>{loading?"나의 일정을 불러오고 있어요":next?next.title:"예약된 일정이 없어요"}</b></span>
    </div>
    <div className="homeStartActions">
      <button className="homeStartPrimary" onClick={()=>setV("modes")}><Mic/><span><b>{next?"오늘의 LIVE 입장":"LIVE 읽기 시작"}</b><small>FLOW 또는 PAGE 선택</small></span><ChevronRight/></button>
      <button onClick={openRooms}><Lock/><span><b>초대 코드로 입장</b><small>받은 코드로 바로 참여</small></span><ChevronRight/></button>
    </div>
    {session&&<button className="homeStartSchedule" onClick={()=>setV("my")}>{next?"내 일정 전체 보기":"MY에서 첫 읽기 일정 만들기"} <ChevronRight/></button>}
  </section>;
}
function HomeReadingPulse({session,onOpenMy}){
  const[progress,setProgress]=useState(()=>readReadingProgress(session));
  useEffect(()=>{
    const update=event=>setProgress(event.detail||readReadingProgress(session));
    window.addEventListener("jjokgo:progress",update);
    return()=>window.removeEventListener("jjokgo:progress",update);
  },[session?.user?.id]);
  return <button type="button" className="homeReadingPulse" onClick={onOpenMy}>
    <span><small>MY READING PULSE</small><b>나의 목소리로 쌓인 기록</b></span>
    <span><b>{progress.pagesNarrated}</b><small>읽은 쪽</small></span>
    <span><b>{progress.minutesRecorded}</b><small>낭독 분</small></span>
    <span><b>{progress.sharedSessions+progress.flowSessions}</b><small>LIVE 참여</small></span>
    <ChevronRight/>
  </button>;
}
function RecommendedBook({onFlow}){
  return <section className="recommendedBooks featuredOnly">
    <div className="sectionHeading"><h3>오늘의 FLOW</h3><small>EDITOR'S SELECTION</small></div>
    <button type="button" className="featuredBook" onClick={onFlow} aria-label="운수 좋은 날 FLOW로 읽기">
      <div className="cover"><small>RIGHTS-CLEARED · 01</small><span>운수 좋은 날</span><i>현진건</i></div>
      <span><small>화면에 흐르는 문장을 따라</small><b>목소리로 만나는<br/>오늘의 한 편</b><em>FLOW 시작하기 <ChevronRight/></em></span>
    </button>
  </section>;
}
const WEEKDAY_LABELS=["월","화","수","목","금","토","일"];
function Calendar({schedules=[],showDiary=true,diaryMessage="등록된 일정이 없어요."}){
  const today=new Date();
  const[visibleMonth,setVisibleMonth]=useState(()=>new Date(today.getFullYear(),today.getMonth(),1));
  const year=visibleMonth.getFullYear();
  const month=visibleMonth.getMonth();
  const firstDay=(new Date(year,month,1).getDay()+6)%7;
  const dayCount=new Date(year,month+1,0).getDate();
  const cells=[...Array(firstDay).fill(null),...Array.from({length:dayCount},(_,i)=>i+1)];
  while(cells.length%7)cells.push(null);
  const isCurrentMonth=year===today.getFullYear()&&month===today.getMonth();
  const completedDays=new Set();
  const visibleSchedules=schedules.filter(schedule=>schedule.is_active);
  const moveMonth=offset=>setVisibleMonth(new Date(year,month+offset,1));
  return <section className="calendar" aria-label={`${year}년 ${month+1}월 읽기 현황`}>
    <div className="calendarHead">
      <strong>{year}년 {month+1}월</strong>
      <div><button type="button" onClick={()=>moveMonth(-1)} aria-label="이전 달">‹</button><button type="button" onClick={()=>moveMonth(1)} aria-label="다음 달">›</button></div>
    </div>
    <div className="cal" role="grid">
      {["월","화","수","목","금","토","일"].map((label,index)=><b key={label} role="columnheader" className={index===5?"saturday":index===6?"sunday":""}>{label}</b>)}
      {cells.map((day,index)=>{
        const weekendClass=index%7===5?"saturday":index%7===6?"sunday":"";
        if(!day)return <span key={`empty-${index}`} className={`empty ${weekendClass}`.trim()} aria-hidden="true"/>;
        const statusClass=isCurrentMonth&&day===today.getDate()?"doing":isCurrentMonth&&completedDays.has(day)?"done":"";
        const daySchedules=visibleSchedules.filter(schedule=>schedule.weekdays.includes(index%7));
        const firstSchedule=daySchedules[0];
        return <span key={`${year}-${month}-${day}`} role="gridcell" className={`${weekendClass} ${statusClass} ${firstSchedule?"scheduled":""}`.trim()} aria-label={`${month+1}월 ${day}일${firstSchedule?`, ${firstSchedule.start_time} ${firstSchedule.title}`:""}`}>{day}{firstSchedule&&<small className="scheduleTime">{firstSchedule.start_time}{daySchedules.length>1?` +${daySchedules.length-1}`:""}</small>}</span>;
      })}
    </div>
    {showDiary&&<div className="scheduleDiary">
      <div className="scheduleDiaryHead"><small>MY JJOKGO DIARY</small><strong>나의 쪽GO 일정</strong></div>
      {visibleSchedules.length?visibleSchedules.map(schedule=><article className="scheduleEntry" key={schedule.id}>
        <div className="scheduleWhen"><small>EVERY WEEK</small><b>{schedule.start_time}—{schedule.end_time}</b></div>
        <div className="scheduleDetail"><span className="scheduleType">정기 일정</span><strong>{schedule.title}</strong><div className="scheduleDays" aria-label={schedule.weekdays.map(day=>`${WEEKDAY_LABELS[day]}요일`).join(", ")}>{schedule.weekdays.map(day=><i key={day}>{WEEKDAY_LABELS[day]}</i>)}</div></div>
      </article>):<div className="scheduleDiaryEmpty">{diaryMessage}</div>}
    </div>}
  </section>
}

async function resizeProfileImage(file){
  if(!file.type.startsWith("image/"))throw new Error("IMAGE_TYPE");
  if(file.size>8*1024*1024)throw new Error("IMAGE_SIZE");
  const objectUrl=URL.createObjectURL(file);
  const image=await new Promise((resolve,reject)=>{
    const element=new Image();
    element.onload=()=>resolve(element);
    element.onerror=()=>{URL.revokeObjectURL(objectUrl);reject(new Error("IMAGE_PROCESS"))};
    element.src=objectUrl;
  });
  const scale=Math.min(1,512/Math.max(image.naturalWidth,image.naturalHeight));
  const canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
  canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
  URL.revokeObjectURL(objectUrl);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("IMAGE_PROCESS")),"image/webp",.84));
}

function MyJoinedRooms({session,onOpen}){
  const[rooms,setRooms]=useState([]);
  const[loading,setLoading]=useState(true);
  const[message,setMessage]=useState("");

  useEffect(()=>{
    let active=true;
    setLoading(true);
    setMessage("");
    fetchJoinedReadingRooms(session.user.id)
      .then(data=>{if(active)setRooms(data)})
      .catch(error=>{
        console.error("Joined rooms load failed",error);
        if(active)setMessage("참여 중인 방을 불러오지 못했어요. 잠시 후 다시 확인해주세요.");
      })
      .finally(()=>{if(active)setLoading(false)});
    return()=>{active=false};
  },[session.user.id]);

  if(loading)return <div className="myRoomsState">참여 중인 방을 확인하는 중…</div>;
  if(message)return <div className="myRoomsState error" role="status">{message}</div>;
  if(!rooms.length)return <div className="myRoomsState"><b>현재 참여 중인 방이 없어요.</b><small>초대 코드로 입장한 방이 여기에 표시됩니다.</small></div>;
  return <div className="myJoinedRooms">{rooms.map(room=><button key={room.id} className="card" onClick={()=>onOpen(room)}>
    <div className="thumb">{room.books?.cover_url?<img src={room.books.cover_url} alt=""/>:"📖"}</div>
    <span><b>{room.name} {room.is_private?"🔒":""}</b><small>{room.books?.title||"책 정보"}{room.current_page?` · ${room.current_page}쪽`:""}</small></span>
    <ChevronRight/>
  </button>)}</div>;
}

function My({session,setV,openRoom}){
  const fallbackNickname=session.user.email?.split("@")[0]||"쪽GO 사용자";
  const savedNickname=session.user.user_metadata?.nickname||fallbackNickname;
  const savedAvatar=session.user.user_metadata?.avatar_url||"";
  const fileRef=useRef(null);
  const[nickname,setNickname]=useState(savedNickname);
  const[avatarUrl,setAvatarUrl]=useState(savedAvatar);
  const[photo,setPhoto]=useState(null);
  const[preview,setPreview]=useState(savedAvatar);
  const[editing,setEditing]=useState(false);
  const[saving,setSaving]=useState(false);
  const[message,setMessage]=useState("");
  const[schedules,setSchedules]=useState([]);
  const[progress,setProgress]=useState(()=>readReadingProgress(session));

  useEffect(()=>()=>{if(preview?.startsWith("blob:"))URL.revokeObjectURL(preview)},[preview]);
  useEffect(()=>{
    const update=event=>setProgress(event.detail||readReadingProgress(session));
    window.addEventListener("jjokgo:progress",update);
    return()=>window.removeEventListener("jjokgo:progress",update);
  },[session.user.id]);

  function choosePhoto(event){
    const file=event.target.files?.[0];
    if(!file)return;
    if(!file.type.startsWith("image/")||file.size>8*1024*1024){setMessage("8MB 이하의 이미지 파일을 선택해주세요.");return;}
    if(preview?.startsWith("blob:"))URL.revokeObjectURL(preview);
    setPhoto(file);
    setPreview(URL.createObjectURL(file));
    setMessage("");
  }

  function cancelEdit(){
    if(preview?.startsWith("blob:"))URL.revokeObjectURL(preview);
    setNickname(savedNickname);setAvatarUrl(savedAvatar);setPreview(savedAvatar);setPhoto(null);setMessage("");setEditing(false);
    if(fileRef.current)fileRef.current.value="";
  }

  async function saveProfile(event){
    event.preventDefault();
    const cleanNickname=nickname.trim();
    if(cleanNickname.length<2){setMessage("닉네임은 2자 이상 입력해주세요.");return;}
    setSaving(true);setMessage("");
    try{
      let nextAvatar=avatarUrl;
      if(photo){
        const resized=await resizeProfileImage(photo);
        const path=`${session.user.id}/avatar.webp`;
        const{error:uploadError}=await supabase.storage.from("avatars").upload(path,resized,{contentType:"image/webp",upsert:true,cacheControl:"3600"});
        if(uploadError)throw uploadError;
        const{data}=supabase.storage.from("avatars").getPublicUrl(path);
        nextAvatar=`${data.publicUrl}?v=${Date.now()}`;
      }
      const{data,error}=await supabase.auth.updateUser({data:{nickname:cleanNickname,avatar_url:nextAvatar}});
      if(error)throw error;
      setNickname(data.user.user_metadata?.nickname||cleanNickname);
      setAvatarUrl(data.user.user_metadata?.avatar_url||nextAvatar);
      setPreview(data.user.user_metadata?.avatar_url||nextAvatar);
      setPhoto(null);setEditing(false);setMessage("프로필을 저장했어요.");
      if(fileRef.current)fileRef.current.value="";
    }catch(error){
      console.error("Profile update failed",error);
      const storageMissing=String(error?.message||"").toLowerCase().includes("bucket");
      setMessage(storageMissing?"프로필 사진 저장소 설정이 아직 적용되지 않았어요.":"프로필을 저장하지 못했어요. 잠시 후 다시 시도해주세요.");
    }finally{setSaving(false)}
  }

  async function logout(){await supabase.auth.signOut();setV("home")}
  return <>
    <section className="profileHero">
      <button type="button" className="avatar" onClick={()=>editing&&fileRef.current?.click()} aria-label={editing?"프로필 사진 선택":"프로필 사진"}>
        {preview?<img src={preview} alt="내 프로필"/>:<UserRound/>}{editing&&<span><Camera/></span>}
      </button>
      <div><small>MY 쪽GO</small><h1>{nickname}님</h1><p>{session.user.email}</p></div>
      {!editing&&<button type="button" className="editProfileButton" onClick={()=>{setEditing(true);setMessage("")}}><Pencil/> 프로필 수정</button>}
    </section>
    {editing&&<form className="profileEditor" onSubmit={saveProfile}>
      <input ref={fileRef} className="profileFileInput" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" onChange={choosePhoto}/>
      <button type="button" className="photoSelectButton" onClick={()=>fileRef.current?.click()}><Camera/> 사진 등록·변경</button>
      <label>닉네임<input required minLength="2" maxLength="30" value={nickname} onChange={event=>setNickname(event.target.value)} autoComplete="nickname"/></label>
      <div className="profileEditorActions"><button type="button" onClick={cancelEdit}><X/> 취소</button><button disabled={saving}><Save/> {saving?"저장 중…":"저장"}</button></div>
    </form>}
    {message&&<div className="profileMessage" role="status">{message}</div>}
    <section className="myOverview" aria-labelledby="my-overview-title"><div className="sectionHeading"><div><small>MY READING PULSE</small><h3 id="my-overview-title">나의 낭독 기록</h3></div><span>목소리와 함께 쌓인 실제 기록</span></div><div className="stats"><div><small>읽은 쪽</small><b>{progress.pagesNarrated}</b><em>PAGES</em></div><div><small>낭독 시간</small><b>{progress.minutesRecorded}</b><em>MINUTES</em></div><div><small>LIVE 참여</small><b>{progress.sharedSessions+progress.flowSessions}</b><em>SESSIONS</em></div></div></section>
    <StampBook session={session} compact/>
    <button type="button" className="myHostPass" onClick={()=>setV("pricing")}><BadgeCheck/><span><small>JJOKGO HOST</small><b>여러 읽기방을 운영하려면</b></span><em>이용권 보기 <ChevronRight/></em></button>
    <h3>나의 일정</h3><Calendar schedules={schedules} showDiary={false}/><ScheduleManager session={session} onSchedulesChange={setSchedules}/>
    <h3>참여 중인 방</h3><MyJoinedRooms session={session} onOpen={openRoom}/>
    <div className="myAccountActions"><small>ACCOUNT</small><button className="logout" onClick={logout}><LogOut/> 로그아웃</button></div>
  </>;
}
