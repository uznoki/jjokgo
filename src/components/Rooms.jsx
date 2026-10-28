import {useCallback,useEffect,useState} from "react";
import {BookOpen,ChevronRight,Copy,Lock,Pencil,ShieldCheck,Trash2,Users} from "lucide-react";
import {supabase} from "../supabase";
import {BOOK_FIELDS,fetchJoinedReadingRooms,guestInviteUrl,joinReadingRoom,normalizeInviteCode} from "../services/readingRooms";
import BookPicker from "./BookPicker";

function roomError(error){
  const message=error?.message||"";
  const lowerMessage=message.toLowerCase();
  if((lowerMessage.includes("jwt")&&lowerMessage.includes("issued"))||lowerMessage.includes("not yet valid"))return "로그인 시간이 맞지 않아 연결을 새로 고쳐야 해요. 기기의 날짜·시간을 자동 설정한 뒤 다시 로그인해주세요.";
  if(lowerMessage.includes("jwt expired")||lowerMessage.includes("invalid jwt"))return "로그인 시간이 만료됐어요. 다시 로그인한 뒤 방을 만들어주세요.";
  if(message.includes("INVALID_INVITE_CODE"))return "초대 코드를 확인해주세요. 일치하는 읽기방이 없어요.";
  if(message.includes("REGISTERED_USER_REQUIRED"))return "방과 책 만들기는 정식 로그인 후 이용할 수 있어요.";
  if(message.includes("HOST_PLAN_REQUIRED"))return "무료로 만들 수 있는 첫 방을 이미 사용했어요. 여러 방을 운영하려면 HOST 이용권이 필요합니다.";
  if(message.includes("INVALID_ISBN"))return "ISBN 자리 수를 확인해주세요.";
  if(message.includes("INVALID_COVER_URL"))return "표지 주소는 https://로 시작해야 해요.";
  if(message.includes("BOOK_METADATA_TOO_LONG"))return "책 정보가 너무 길어요. 제목과 상세 정보를 줄여주세요.";
  if(message.includes("BOOK_UPDATE_DENIED"))return "이 책 정보를 수정할 권한이 없어요.";
  if(message.includes("INVALID_ROOM_NAME"))return "방 이름은 1자 이상 100자 이하로 입력해주세요.";
  if(message.includes("INVALID_BOOK_ID"))return "선택한 책을 찾지 못했어요. 책을 다시 검색해주세요.";
  if(message.includes("ROOM_OWNER_REQUIRED"))return "방을 만든 사람만 방 이름을 수정할 수 있어요.";
  if(message.includes("update_reading_room_details"))return "방 설정 데이터베이스 업데이트가 아직 적용되지 않았어요.";
  if(message.includes("delete_reading_room"))return "방 삭제 데이터베이스 설정이 아직 적용되지 않았어요.";
  if(message.includes("total_pages")||message.includes("reading_start_page")||message.includes("reading_end_page")||message.includes("current_page"))return "읽기 페이지 데이터베이스 설정이 아직 적용되지 않았어요.";
  if(message.includes("join_reading_room_by_code")||message.includes("reading_room_members")){
    return "초대 기능의 데이터베이스 설정이 아직 적용되지 않았어요.";
  }
  if(message.includes("save_catalog_book")||message.includes("author")||message.includes("publisher")||message.includes("cover_url")||message.includes("isbn_")){
    return "도서 카탈로그 데이터베이스 설정이 아직 적용되지 않았어요.";
  }
  return message||"읽기방 정보를 불러오지 못했어요.";
}

function RoomCard({room,onOpen,showInvite=false,onEditBook,onEditName,onDelete}){
  const [copied,setCopied]=useState(false);
  async function copyCode(){
    if(!room.invite_code)return;
    await navigator.clipboard.writeText(guestInviteUrl(room.invite_code));
    setCopied(true);
    setTimeout(()=>setCopied(false),1200);
  }
  return <div className="roomListCard">
    <button className="roomCardOpen" onClick={()=>onOpen(room)}>
      <div className="thumb">{room.books?.cover_url?<img src={room.books.cover_url} alt=""/>:"📖"}</div>
      <span>
        <b>{room.name} {room.is_private?"🔒":""}</b>
        <small>{room.books?.title||"책 정보"}{room.books?.author?` · ${room.books.author}`:""}</small>
      </span>
      <ChevronRight/>
    </button>
    {showInvite&&<div className="roomOwnerActions">
      <button className="editRoomButton" onClick={()=>onEditName(room)}><Pencil/> 방 설정</button>
      {room.invite_code&&<button className="inviteCode" onClick={copyCode} aria-label="게스트 초대 링크 복사"><Copy/> {copied?"링크 복사됨":room.invite_code}</button>}
      {room.books&&<button className="editBookButton" onClick={()=>onEditBook(room.books)}><Pencil/> 책 정보 보완</button>}
      <button className="deleteRoomButton" onClick={()=>onDelete(room)}><Trash2/> 방 삭제</button>
    </div>}
  </div>;
}

function RoomDeleteConfirm({room,onClose,onDeleted}){
  const [deleting,setDeleting]=useState(false);
  const [message,setMessage]=useState("");

  useEffect(()=>{
    const closeOnEscape=event=>{if(event.key==="Escape"&&!deleting)onClose()};
    window.addEventListener("keydown",closeOnEscape);
    return()=>window.removeEventListener("keydown",closeOnEscape);
  },[deleting,onClose]);

  async function removeRoom(){
    setDeleting(true);
    setMessage("");
    const {error}=await supabase.rpc("delete_reading_room",{p_room_id:String(room.id)});
    if(error){setMessage(roomError(error));setDeleting(false);return;}
    await onDeleted();
    setDeleting(false);
    onClose();
  }

  return <div className="roomDialogBackdrop" onMouseDown={event=>{if(event.target===event.currentTarget&&!deleting)onClose()}}>
    <section className="roomDeleteConfirm" role="alertdialog" aria-modal="true" aria-labelledby="room-delete-title" aria-describedby="room-delete-description">
      <Trash2/>
      <div><b id="room-delete-title">‘{room.name}’ 방을 삭제할까요?</b><p id="room-delete-description">참여자들은 더 이상 이 방과 초대 링크에 접근할 수 없습니다. 책 정보는 카탈로그에 남지만, 방은 복구할 수 없어요.</p></div>
      <div className="roomDeleteActions"><button type="button" onClick={onClose} disabled={deleting}>취소</button><button type="button" onClick={removeRoom} disabled={deleting}>{deleting?"삭제 중…":"방 삭제 확인"}</button></div>
      {message&&<p className="roomDeleteMessage" role="status">{message}</p>}
    </section>
  </div>;
}

function roomBookForPicker(book){
  if(!book)return null;
  return {
    id:book.id,
    title:book.title||"",
    author:book.author||"",
    publisher:book.publisher||"",
    publishedDate:book.published_date||"",
    isbn10:book.isbn_10||"",
    isbn13:book.isbn_13||"",
    coverUrl:book.cover_url||"",
    source:"jjokgo",
    externalId:""
  };
}

function RoomSettingsEditor({room,onClose,onSaved}){
  const [name,setName]=useState(room.name||"");
  const [selectedBook,setSelectedBook]=useState(()=>roomBookForPicker(room.books));
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState("");

  async function save(){
    const cleanName=name.trim();
    if(!cleanName||cleanName.length>100){setMessage("방 이름은 1자 이상 100자 이하로 입력해주세요.");return;}
    if(!selectedBook){setMessage("함께 읽을 책을 선택해주세요.");return;}
    setSaving(true);
    setMessage("");
    let bookId=room.books?.id||room.book_id;
    if(String(selectedBook.id||"")!==String(bookId||"")){
      const {data:bookResult,error:bookError}=await supabase.rpc("save_catalog_book",{
        p_title:selectedBook.title,
        p_author:selectedBook.author||null,
        p_publisher:selectedBook.publisher||null,
        p_published_date:selectedBook.publishedDate||null,
        p_isbn_10:selectedBook.isbn10||null,
        p_isbn_13:selectedBook.isbn13||null,
        p_cover_url:selectedBook.coverUrl||null,
        p_source:selectedBook.source||"manual",
        p_external_id:selectedBook.externalId||null
      });
      const savedBook=Array.isArray(bookResult)?bookResult[0]:bookResult;
      if(bookError||!savedBook?.id){setMessage("책을 연결하지 못했어요: "+roomError(bookError));setSaving(false);return;}
      bookId=savedBook.id;
    }
    const {error}=await supabase.rpc("update_reading_room_details",{
      p_room_id:String(room.id),p_name:cleanName,p_book_id:bookId
    });
    if(error){setMessage(roomError(error));setSaving(false);return;}
    await onSaved();
    setSaving(false);
    onClose();
  }

  return <section className="bookEditor roomNameEditor">
    <div className="bookEditorHeading"><div><Pencil/><span><b>방 설정</b><small>방 이름과 함께 읽을 책을 바꿀 수 있어요.</small></span></div><button type="button" onClick={onClose}>닫기</button></div>
    <div className="roomSettingsForm">
      <label>방 이름<input required autoFocus maxLength="100" value={name} onChange={event=>setName(event.target.value)}/></label>
      <BookPicker selected={selectedBook} onSelect={setSelectedBook}/>
      {String(selectedBook?.id||"")!==String(room.books?.id||room.book_id||"")&&<p className="roomSettingsNotice">책을 교체하면 이전 책의 페이지 위치는 새 책의 1쪽부터 다시 시작합니다. 초대 링크와 참여자는 그대로 유지돼요.</p>}
      <button type="button" className="wide" disabled={saving} onClick={save}>{saving?"저장 중…":"방 설정 저장"}</button>
    </div>
    {message&&<div className="roomMessage" role="status">{message}</div>}
  </section>;
}

function BookMetadataEditor({book,onClose,onSaved}){
  const [fields,setFields]=useState({
    title:book.title||"",author:book.author||"",publisher:book.publisher||"",
    published_date:book.published_date||"",isbn_10:book.isbn_10||"",isbn_13:book.isbn_13||"",cover_url:book.cover_url||""
  });
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState("");
  const update=(key,value)=>setFields(current=>({...current,[key]:value}));

  async function save(event){
    event.preventDefault();
    if(!fields.title.trim()||!fields.author.trim()){setMessage("책 제목과 저자를 입력해주세요.");return;}
    setSaving(true);
    setMessage("");
    const {error}=await supabase.rpc("update_book_metadata",{
      p_book_id:book.id,
      p_title:fields.title,
      p_author:fields.author,
      p_publisher:fields.publisher||null,
      p_published_date:fields.published_date||null,
      p_isbn_10:fields.isbn_10||null,
      p_isbn_13:fields.isbn_13||null,
      p_cover_url:fields.cover_url||null
    });
    if(error){setMessage(roomError(error));setSaving(false);return;}
    await onSaved();
    setSaving(false);
    onClose();
  }

  return <section className="bookEditor">
    <div className="bookEditorHeading"><div><BookOpen/><span><b>책 정보 보완</b><small>임시 등록한 책도 언제든 완성할 수 있어요.</small></span></div><button onClick={onClose}>닫기</button></div>
    <form onSubmit={save}>
      <label>책 제목<input required maxLength="300" value={fields.title} onChange={event=>update("title",event.target.value)}/></label>
      <label>저자<input required maxLength="300" value={fields.author} onChange={event=>update("author",event.target.value)}/></label>
      <label>출판사<input maxLength="300" value={fields.publisher} onChange={event=>update("publisher",event.target.value)}/></label>
      <label>출간일<input maxLength="32" value={fields.published_date} onChange={event=>update("published_date",event.target.value)} placeholder="예: 2026-08-20"/></label>
      <label>ISBN-13<input inputMode="numeric" maxLength="17" value={fields.isbn_13} onChange={event=>update("isbn_13",event.target.value)}/></label>
      <label>ISBN-10<input maxLength="13" value={fields.isbn_10} onChange={event=>update("isbn_10",event.target.value)}/></label>
      <label className="bookCoverUrl">표지 이미지 주소<input type="url" maxLength="2048" pattern="https://.*" value={fields.cover_url} onChange={event=>update("cover_url",event.target.value)} placeholder="https://"/></label>
      <button className="wide" disabled={saving}>{saving?"저장 중…":"책 정보 저장"}</button>
    </form>
    {message&&<div className="roomMessage">{message}</div>}
  </section>;
}

export function Rooms({setV,open,session,openAuth}){
  const isGuest=Boolean(session?.user?.is_anonymous);
  const [ownedRooms,setOwnedRooms]=useState([]);
  const [joinedRooms,setJoinedRooms]=useState([]);
  const [activeTab,setActiveTab]=useState("joined");
  const [inviteCode,setInviteCode]=useState("");
  const [busy,setBusy]=useState(true);
  const [joining,setJoining]=useState(false);
  const [message,setMessage]=useState("");
  const [editingBook,setEditingBook]=useState(null);
  const [editingRoom,setEditingRoom]=useState(null);
  const [deletingRoom,setDeletingRoom]=useState(null);

  const loadRooms=useCallback(async()=>{
    if(!session){setBusy(false);return;}
    setBusy(true);
    setMessage("");
    const ownedRequest=isGuest
      ?Promise.resolve({data:[],error:null})
      :supabase.from("reading_rooms").select(`*, books(${BOOK_FIELDS})`).eq("owner_id",session.user.id).order("created_at",{ascending:false});
    const [ownedResult,membershipResult]=await Promise.all([
      ownedRequest,
      fetchJoinedReadingRooms(session.user.id).then(data=>({data,error:null})).catch(error=>({data:null,error}))
    ]);
    if(ownedResult.error)setMessage(roomError(ownedResult.error));
    else setOwnedRooms(ownedResult.data||[]);
    if(membershipResult.error)setMessage(roomError(membershipResult.error));
    else setJoinedRooms(membershipResult.data||[]);
    setBusy(false);
  },[isGuest,session]);

  useEffect(()=>{loadRooms()},[loadRooms]);

  async function joinRoom(event){
    event.preventDefault();
    if(!session)return openAuth();
    setJoining(true);
    setMessage("");
    try{
      const room=await joinReadingRoom(inviteCode);
      setInviteCode("");
      setMessage("읽기방에 입장했어요!");
      setActiveTab("joined");
      await loadRooms();
      open(room);
    }catch(error){
      setMessage(roomError(error));
    }finally{
      setJoining(false);
    }
  }

  const visibleRooms=activeTab==="joined"?joinedRooms:ownedRooms;
  return <>
    <div className="roomFormatLabel">쪽GO PAGE · LIVE ROOMS</div>
    <h1>PAGE 읽기방</h1>
    <form className="joinRoomForm" onSubmit={joinRoom}>
      <Lock/>
      <input
        required
        minLength="6"
        maxLength="12"
        value={inviteCode}
        onChange={event=>setInviteCode(normalizeInviteCode(event.target.value))}
        placeholder="초대 코드 입력"
        aria-label="읽기방 초대 코드"
      />
      <button disabled={joining}>{joining?"입장 중…":"방 입장"}</button>
    </form>
    {message&&<div className="roomMessage" role="status">{message}</div>}
    {deletingRoom&&<RoomDeleteConfirm room={deletingRoom} onClose={()=>setDeletingRoom(null)} onDeleted={loadRooms}/>}
    {editingRoom&&<RoomSettingsEditor room={editingRoom} onClose={()=>setEditingRoom(null)} onSaved={loadRooms}/>} {/* room settings */}
    {editingBook&&<BookMetadataEditor book={editingBook} onClose={()=>setEditingBook(null)} onSaved={loadRooms}/>} {/* book metadata */}

    <div className="roomTabs" role="tablist">
      <button className={activeTab==="joined"?"active":""} onClick={()=>setActiveTab("joined")}>
        참여 중인 방 <small>{joinedRooms.length}</small>
      </button>
      {!isGuest&&<button className={activeTab==="owned"?"active":""} onClick={()=>setActiveTab("owned")}>
        내가 만든 방 <small>{ownedRooms.length}</small>
      </button>}
    </div>

    {busy&&<div className="loading">읽기방 불러오는 중…</div>}
    {!busy&&visibleRooms.length===0&&
      <div className="emptyRooms"><Users/><b>{activeTab==="joined"?"아직 참여 중인 방이 없어요":"아직 만든 읽기방이 없어요"}</b><small>{activeTab==="joined"?"초대 코드를 입력해 함께 읽어보세요.":"새 읽기방을 만들고 사람들을 초대해보세요."}</small></div>
    }
    {!busy&&visibleRooms.map(room=><RoomCard key={room.id} room={room} onOpen={open} showInvite={activeTab==="owned"} onEditBook={book=>{setEditingRoom(null);setDeletingRoom(null);setEditingBook(book)}} onEditName={selectedRoom=>{setEditingBook(null);setDeletingRoom(null);setEditingRoom(selectedRoom)}} onDelete={selectedRoom=>{setEditingBook(null);setEditingRoom(null);setDeletingRoom(selectedRoom)}}/>)}

    {!isGuest&&<button className="wide" onClick={()=>session?setV("createRoom"):openAuth()}>+ PAGE 읽기방 만들기</button>}
  </>;
}

export function CreateRoom({setV,session}){
  const [name,setName]=useState("");
  const [selectedBook,setSelectedBook]=useState(null);
  const [totalPages,setTotalPages]=useState("");
  const [startPage,setStartPage]=useState("1");
  const [endPage,setEndPage]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [createdRoom,setCreatedRoom]=useState(null);
  const [copied,setCopied]=useState(false);
  const [needsHost,setNeedsHost]=useState(false);

  function selectBook(book){
    setSelectedBook(book);
    if(book?.pageCount&&!totalPages)setTotalPages(String(book.pageCount));
  }

  async function createRoom(){
    if(!session)return;
    if(!name.trim()){setMessage("방 이름을 입력해주세요.");return;}
    if(!selectedBook){setMessage("함께 읽을 책을 검색하거나 직접 등록해주세요.");return;}
    const parsedTotal=totalPages===""?null:Number(totalPages);
    const parsedStart=Number(startPage);
    const parsedEnd=Number(endPage);
    if(!Number.isInteger(parsedStart)||!Number.isInteger(parsedEnd)||parsedStart<1||parsedEnd<parsedStart){setMessage("오늘 읽을 시작 쪽과 마지막 쪽을 확인해주세요.");return;}
    if(parsedTotal!==null&&(!Number.isInteger(parsedTotal)||parsedTotal<parsedEnd||parsedTotal>20000)){setMessage("책 전체 쪽수는 오늘 읽을 마지막 쪽보다 크거나 같아야 해요.");return;}
    setBusy(true);
    setNeedsHost(false);
    setMessage("");
    const{data:refreshData,error:refreshError}=await supabase.auth.refreshSession();
    const activeSession=refreshData?.session;
    if(refreshError||!activeSession){
      setMessage("로그인 연결을 새로 고치지 못했어요. 다시 로그인한 뒤 시도해주세요.");
      setBusy(false);
      return;
    }
    const {data:bookResult,error:bookError}=await supabase.rpc("save_catalog_book",{
      p_title:selectedBook.title,
      p_author:selectedBook.author||null,
      p_publisher:selectedBook.publisher||null,
      p_published_date:selectedBook.publishedDate||null,
      p_isbn_10:selectedBook.isbn10||null,
      p_isbn_13:selectedBook.isbn13||null,
      p_cover_url:selectedBook.coverUrl||null,
      p_source:selectedBook.source||"manual",
      p_external_id:selectedBook.externalId||null
    });
    const bookData=Array.isArray(bookResult)?bookResult[0]:bookResult;
    if(bookError||!bookData){
      setMessage("책을 등록하지 못했어요: "+roomError(bookError));
      setBusy(false);
      return;
    }
    const {data,error}=await supabase.from("reading_rooms").insert({
      name:name.trim(),book_id:bookData.id,owner_id:activeSession.user.id,is_private:true,
      total_pages:parsedTotal,reading_start_page:parsedStart,reading_end_page:parsedEnd,current_page:parsedStart,page_updated_by:activeSession.user.id
    }).select("id,name,invite_code,total_pages,reading_start_page,reading_end_page,current_page").single();
    if(error){
      setMessage("방을 만들지 못했어요: "+roomError(error));
      if(String(error.message||"").includes("HOST_PLAN_REQUIRED"))setNeedsHost(true);
      setBusy(false);
      return;
    }
    setCreatedRoom(data);
    setBusy(false);
  }

  async function copyInvite(){
    await navigator.clipboard.writeText(guestInviteUrl(createdRoom.invite_code));
    setCopied(true);
  }

  if(createdRoom){
    return <section className="auth createdRoom">
      <h1>PAGE 읽기방이 만들어졌어요!</h1>
      <p>함께 읽을 사람에게 게스트 초대 링크를 보내주세요.</p>
      <button className="createdInviteCode" onClick={copyInvite}><Copy/><b>{createdRoom.invite_code}</b><small>{copied?"초대 링크가 복사됐어요":"눌러서 게스트 링크 복사"}</small></button>
      <button className="wide" onClick={()=>setV("rooms")}>읽기방 목록으로</button>
    </section>;
  }

  return <section className="auth">
    <button className="back" onClick={()=>setV("rooms")}>‹ PAGE 읽기방</button>
    <div className="roomFormatLabel">쪽GO PAGE · EACH BOOK, ONE VOICE</div>
    <h1>PAGE 읽기방 만들기</h1>
    <p>같은 책을 각자 준비하고, 서로의 목소리를 들으며 읽는 LIVE 독서방이에요.</p>
    <aside className="pageRightsNotice"><ShieldCheck/><div><b>본문을 제공하지 않는 읽기방</b><span>검색 결과는 책 정보만 연결합니다. 참여자는 각자 소장하거나 적법하게 이용할 수 있는 책을 준비해주세요.</span></div></aside>
    <div className="createRoomForm">
      <label>방 이름<input required maxLength="100" value={name} onChange={event=>setName(event.target.value)} placeholder="예: 우리 가족 책방"/></label>
      <BookPicker selected={selectedBook} onSelect={selectBook}/>
      <section className="pagePlanFields" aria-labelledby="page-plan-title">
        <div className="pagePlanHeading"><b id="page-plan-title">오늘 읽을 페이지</b><small>실제 가지고 있는 책의 페이지를 기준으로 입력해주세요.</small></div>
        <label>책 전체 쪽수 <small>선택</small><input type="number" inputMode="numeric" min="1" max="20000" value={totalPages} onChange={event=>setTotalPages(event.target.value)} placeholder="예: 312"/></label>
        <label>시작 쪽<input required type="number" inputMode="numeric" min="1" max="20000" value={startPage} onChange={event=>setStartPage(event.target.value)}/></label>
        <label>마지막 쪽<input required type="number" inputMode="numeric" min={startPage||1} max={totalPages||20000} value={endPage} onChange={event=>setEndPage(event.target.value)} placeholder="예: 20"/></label>
        <p>전체 쪽수를 모르면 비워두어도 괜찮아요. 방을 만든 뒤 방장이 다시 설정할 수 있어요.</p>
      </section>
      <button type="button" className="wide" disabled={busy} onClick={createRoom}>{busy?"만드는 중…":"방 만들기"}</button>
    </div>
    {message&&<div className="authMsg">{message}</div>}
    {needsHost&&<button type="button" className="hostUpgradeInline" onClick={()=>setV("pricing")}>HOST 30일 이용권 보기 <ChevronRight/></button>}
  </section>;
}
