/* Nosso Álbum — sincronização Supabase */
const SUPABASE_URL = "https://yylesgycquttsvdyyszy.supabase.co";
const SUPABASE_KEY = "sb_publishable_aBluFxf6UQ1BleM5EX7xSw_5igcEId2";
const PHOTO_BUCKET = "trip-photos";
const FAMILY_BUCKET = "family-photos";
const STORAGE_KEY = "nosso-album-v1";
const FAMILY_KEY = "nosso-album-family-v1";
const MIGRATION_KEY = "nosso-album-cloud-migrated-v1";
const DEFAULT_FAMILY = [
 {name:"Pessoa 1",emoji:"👨🏻",photo:""},{name:"Pessoa 2",emoji:"👩🏻",photo:""},
 {name:"Pessoa 3",emoji:"🧒🏻",photo:""},{name:"Pessoa 4",emoji:"👧🏻",photo:""}
];
const FAMILY_IDS = ["10000000-0000-4000-8000-000000000001","10000000-0000-4000-8000-000000000002","10000000-0000-4000-8000-000000000003","10000000-0000-4000-8000-000000000004"];
const $ = id => document.getElementById(id);
const db = window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
let family=loadFamily(), places=loadPlaces(), map, markers=[], selectedPoint=null, currentPlaceId=null, currentPhotoIndex=0, pendingPhotoFiles=[], searchTerm="", geocodeTimer=null, geocodeRequest=0, syncBusy=false;
function loadFamily(){try{const x=JSON.parse(localStorage.getItem(FAMILY_KEY)||"null");return Array.isArray(x)&&x.length===4?x:DEFAULT_FAMILY.map(x=>({...x}))}catch{return DEFAULT_FAMILY.map(x=>({...x}))}}
function loadPlaces(){try{const x=JSON.parse(localStorage.getItem(STORAGE_KEY)||"[]");return Array.isArray(x)?x:[]}catch{return []}}
function cacheLocal(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(places));localStorage.setItem(FAMILY_KEY,JSON.stringify(family))}catch(e){console.warn("Cache local indisponível",e)}}
function escapeHTML(value=""){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function setSyncStatus(message,isError=false){let el=$("syncStatus");if(!el){el=document.createElement("div");el.id="syncStatus";el.className="sync-status";document.querySelector(".topbar").appendChild(el)}el.textContent=message;el.dataset.error=isError?"true":"false"}
function familyAvatar(person,className=""){return person.photo?'<img class="'+className+'" src="'+person.photo+'" alt="'+escapeHTML(person.name)+'">':'<span class="'+className+' avatar-fallback">'+(person.emoji||"🙂")+'</span>'}
function compressImage(file,max=1600,quality=.82){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=reject;reader.onload=()=>{const img=new Image();img.onerror=reject;img.onload=()=>{const scale=Math.min(1,max/Math.max(img.width,img.height));const c=document.createElement("canvas");c.width=Math.round(img.width*scale);c.height=Math.round(img.height*scale);c.getContext("2d").drawImage(img,0,0,c.width,c.height);c.toBlob(blob=>blob?resolve(blob):reject(new Error("Falha ao comprimir imagem")),"image/jpeg",quality)};img.src=reader.result};reader.readAsDataURL(file)})}
async function uploadImage(file,bucket,path){const blob=await compressImage(file,bucket===FAMILY_BUCKET?480:1600,.82);const {error}=await db.storage.from(bucket).upload(path,blob,{upsert:true,contentType:"image/jpeg"});if(error)throw error;return db.storage.from(bucket).getPublicUrl(path).data.publicUrl}
async function uploadDataUrl(data,bucket,path){const response=await fetch(data);const blob=await response.blob();const {error}=await db.storage.from(bucket).upload(path,blob,{upsert:true,contentType:blob.type||"image/jpeg"});if(error)throw error;return db.storage.from(bucket).getPublicUrl(path).data.publicUrl}
function pathFromUrl(url,bucket){if(!url)return null;const marker="/storage/v1/object/public/"+bucket+"/";const i=url.indexOf(marker);return i>=0?decodeURIComponent(url.slice(i+marker.length)):null}
function photoUrl(bucket,path){return db.storage.from(bucket).getPublicUrl(path).data.publicUrl}
function normalizeFamilyRows(rows){return rows.sort((a,b)=>(a.sort_order??0)-(b.sort_order??0)).slice(0,4).map((r,i)=>({id:r.id,name:r.display_name||"Familiar",emoji:r.avatar_emoji||DEFAULT_FAMILY[i].emoji,photo:r.photo_path?photoUrl(FAMILY_BUCKET,r.photo_path):"",photo_path:r.photo_path||null,sort_order:r.sort_order??i}))}
async function loadCloud(){
 setSyncStatus("Conectando à nuvem…");
 const [tripRes,familyRes]=await Promise.all([
  db.from("trips").select("id,title,visited_at,city,description,latitude,longitude"),
  db.from("family_members").select("id,display_name,avatar_emoji,sort_order,photo_path").order("sort_order")
 ]);
 if(tripRes.error)throw tripRes.error;if(familyRes.error)throw familyRes.error;
 const tripIds=(tripRes.data||[]).map(x=>x.id);
 let photoRows=[];
 if(tripIds.length){const p=await db.from("trip_photos").select("id,trip_id,storage_path,caption,position").in("trip_id",tripIds).order("position");if(p.error)throw p.error;photoRows=p.data||[]}
 places=(tripRes.data||[]).map(t=>({id:t.id,name:t.title,date:t.visited_at||"",city:t.city||"",description:t.description||"",lat:Number(t.latitude),lng:Number(t.longitude),photos:photoRows.filter(p=>p.trip_id===t.id).map(p=>({id:p.id,path:p.storage_path,data:photoUrl(PHOTO_BUCKET,p.storage_path),caption:p.caption||""}))}));
 if(familyRes.data?.length){family=normalizeFamilyRows(familyRes.data);while(family.length<4){const i=family.length;family.push({...DEFAULT_FAMILY[i],id:FAMILY_IDS[i],sort_order:i})}}
 cacheLocal();renderAll();if(currentPlaceId&&$("albumDialog").open)renderSlide();
 setSyncStatus("Sincronizado com a família");
}
async function savePlaceCloud(place){
 const payload={id:place.id,title:place.name,visited_at:place.date||null,city:place.city||null,description:place.description||null,latitude:place.lat,longitude:place.lng};
 const {error}=await db.from("trips").upsert(payload);if(error)throw error;
}
async function saveFamilyCloud(){
 for(let i=0;i<family.length;i++){
  const p=family[i];const id=p.id||FAMILY_IDS[i];
  let path=p.photo_path||pathFromUrl(p.photo,FAMILY_BUCKET);
  if(p.photo?.startsWith("data:")){
   const uploadPath="family/"+id+".jpg";
   await uploadDataUrl(p.photo,FAMILY_BUCKET,uploadPath);
   path=uploadPath;
   const check=await db.storage.from(FAMILY_BUCKET).download(uploadPath);
   if(check.error)throw new Error("A foto foi enviada, mas não conseguimos confirmá-la no bucket family-photos: "+check.error.message);
  }
  const {data,error}=await db.from("family_members").upsert({
   id,display_name:p.name,avatar_emoji:p.emoji||DEFAULT_FAMILY[i].emoji,
   sort_order:i,photo_path:path||null
  }).select("id,photo_path").single();
  if(error)throw new Error("Não foi possível registrar o familiar no banco: "+error.message);
  if(!data||data.id!==id)throw new Error("O Supabase não confirmou o cadastro do familiar "+p.name+".");
  if(path&&data.photo_path!==path)throw new Error("O banco não confirmou o caminho da foto de "+p.name+".");
  p.id=id;p.photo_path=path||null;if(path)p.photo=photoUrl(FAMILY_BUCKET,path);
 }
 cacheLocal();
}
async function savePhotoCloud(place,file,caption){
 const id=crypto.randomUUID(),path=place.id+"/"+id+".jpg";
 const url=await uploadImage(file,PHOTO_BUCKET,path);
 const {error}=await db.from("trip_photos").insert({id,trip_id:place.id,storage_path:path,caption:caption||"",position:place.photos.length});
 if(error){await db.storage.from(PHOTO_BUCKET).remove([path]);throw error}
 place.photos.push({id,path,data:url,caption:caption||""});currentPhotoIndex=place.photos.length-1;cacheLocal();renderAll();renderSlide();
}
async function migrateLocalData(){
 if(localStorage.getItem(MIGRATION_KEY)==="done")return;
 const localPlaces=loadPlaces(),localFamily=loadFamily();
 if(!localPlaces.length&&!localFamily.some((p,i)=>p.name!==DEFAULT_FAMILY[i].name||p.photo)) {localStorage.setItem(MIGRATION_KEY,"done");return}
 setSyncStatus("Importando suas memórias antigas…");
 for(const p of localPlaces){
  const place={...p,id:p.id||crypto.randomUUID(),photos:[]};
  await savePlaceCloud(place);
  for(let i=0;i<(p.photos||[]).length;i++){const old=p.photos[i];if(old.data?.startsWith("data:")){const path=place.id+"/"+(old.id||crypto.randomUUID())+".jpg";await uploadDataUrl(old.data,PHOTO_BUCKET,path);const {error}=await db.from("trip_photos").upsert({id:old.id||crypto.randomUUID(),trip_id:place.id,storage_path:path,caption:old.caption||"",position:i});if(error)throw error}}
 }
 family=localFamily.map((p,i)=>({...p,id:FAMILY_IDS[i],sort_order:i}));
 await saveFamilyCloud();
 localStorage.setItem(MIGRATION_KEY,"done");
}
function markerIcon(){const avatars=family.map((p,i)=>'<span class="marker-person marker-person-'+i+'" title="'+escapeHTML(p.name)+'"><span class="marker-head"><span class="marker-face-fallback">'+(p.emoji||"🙂")+'</span>'+(p.photo?'<img class="marker-face-photo" src="'+p.photo+'" alt="'+escapeHTML(p.name)+'">':"")+'</span><span class="marker-body"></span></span>').join("");return L.divIcon({className:"memory-marker",html:'<div class="marker-wrap"><div class="avatar-cluster">'+avatars+'</div><div class="marker-pin"></div></div>',iconSize:[100,91],iconAnchor:[50,58]})}
function renderMarkers(){if(!map)return;markers.forEach(m=>map.removeLayer(m));markers=[];places.forEach(p=>{if(!Number.isFinite(p.lat)||!Number.isFinite(p.lng))return;const m=L.marker([p.lat,p.lng],{icon:markerIcon(),title:p.name}).addTo(map);m.on("click",()=>openAlbum(p.id));markers.push(m)})}
function fitPlaces(){const points=places.filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lng)).map(p=>[p.lat,p.lng]);if(points.length)map.fitBounds(points,{padding:[60,60],maxZoom:13})}
function renderList(){const list=$("placeList"),filtered=places.filter(p=>(p.name+" "+(p.city||"")).toLowerCase().includes(searchTerm));if(!filtered.length){list.innerHTML='<div class="empty-list"><span>🗺️</span><p>'+(places.length?"Nenhum lugar encontrado.":"Nosso mapa está esperando a primeira aventura.")+'</p><button class="text-button" id="firstPlaceButton" type="button">Adicionar '+(places.length?"um lugar":"primeiro lugar")+' →</button></div>';$("firstPlaceButton").addEventListener("click",openPlaceForm);return}list.innerHTML=filtered.slice().sort((a,b)=>(b.date||"").localeCompare(a.date||"")).map(p=>'<article class="place-item" data-place-id="'+p.id+'"><div class="place-thumb">'+(p.photos?.[0]?.data?'<img src="'+p.photos[0].data+'" alt="">':"✧")+'</div><div class="place-info"><strong>'+escapeHTML(p.name)+'</strong><small>'+escapeHTML(p.city||formatDate(p.date)||"Memória da família")+'</small><small class="place-photo-count">'+(p.photos?.length||0)+' fotografia(s)</small></div></article>').join("");list.querySelectorAll("[data-place-id]").forEach(el=>el.addEventListener("click",()=>{const p=places.find(x=>x.id===el.dataset.placeId);if(p){map.setView([p.lat,p.lng],14);openAlbum(p.id)}}))}
function renderAll(){if(!map)return;renderList();renderMarkers();$("placeCount").textContent=places.length;$("photoCount").textContent=places.reduce((n,p)=>n+(p.photos?.length||0),0)}
function formatDate(date){if(!date)return"";const [y,m,d]=date.split("-");return d+"/"+m+"/"+y}
function openPlaceForm(place=null){$("placeForm").reset();$("placeError").textContent="";$("locationSuggestions").innerHTML="";selectedPoint=place?{lat:place.lat,lng:place.lng}:null;$("placeName").value=place?.name||"";$("placeDate").value=place?.date||new Date().toISOString().slice(0,10);$("placeCity").value=place?.city||"";$("placeDescription").value=place?.description||"";$("selectedLocationText").textContent=selectedPoint?"Localização salva no mapa. Você pode pesquisar outro local se quiser.":"Digite o nome do local e selecione uma sugestão.";$("placeDialog").dataset.editId=place?.id||"";$("placeDialog").showModal()}
function openAlbum(id){const p=places.find(x=>x.id===id);if(!p)return;currentPlaceId=id;currentPhotoIndex=0;$("albumTitle").textContent=p.name;$("albumMeta").textContent=[p.city,formatDate(p.date)].filter(Boolean).join(" · ")||"Uma lembrança da família";$("albumDescription").textContent=p.description||"";renderSlide();renderFamily();$("albumDialog").showModal()}
function renderSlide(){const p=places.find(x=>x.id===currentPlaceId);if(!p)return;const photos=p.photos||[],photo=photos[currentPhotoIndex];if(!photo){$("slideshow").innerHTML='<div class="slide-empty"><span>📷</span><p>Adicione fotos para montar este álbum.</p></div>';$("slideCounter").textContent="0 / 0";$("photoCaption").textContent="";return}$("slideshow").innerHTML='<img src="'+photo.data+'" alt="'+escapeHTML(photo.caption||"Foto da viagem")+'">';$("slideCounter").textContent=(currentPhotoIndex+1)+" / "+photos.length;$("photoCaption").textContent=photo.caption||""}
function renderFamily(){$("albumFamily").innerHTML='<span>QUEM ESTAVA NESSA MEMÓRIA</span>'+family.map(p=>'<div class="family-person">'+familyAvatar(p,"family-person-photo")+escapeHTML(p.name)+'</div>').join("")}
function renderFamilyEditor(){$("familyEditor").innerHTML=family.map((p,i)=>'<div class="family-edit-row"><div class="family-edit-avatar">'+familyAvatar(p,"family-preview")+'</div><div class="family-edit-fields"><label>Nome<input type="text" maxlength="45" data-family-name="'+i+'" value="'+escapeHTML(p.name)+'" required></label><label class="family-photo-picker">Escolher foto<input type="file" accept="image/*" data-family-photo="'+i+'"><span>Selecionar imagem</span></label></div></div>').join("");$("familyEditor").querySelectorAll("[data-family-photo]").forEach(input=>input.addEventListener("change",async e=>{const f=e.target.files?.[0];if(!f)return;try{family[Number(input.dataset.familyPhoto)].photo=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(f)});family[Number(input.dataset.familyPhoto)].photo_path=null;renderFamilyEditor()}catch(err){alert("Não foi possível carregar a foto.")}}))}
async function searchLocation(query){const request=++geocodeRequest,box=$("locationSuggestions"),term=query.trim();if(term.length<3){box.innerHTML="";return}box.innerHTML='<div class="location-search-status">Procurando locais...</div>';try{let results=[];try{const r=await fetch("https://photon.komoot.io/api/?q="+encodeURIComponent(term)+"&limit=6&lang=pt",{headers:{Accept:"application/json"}});if(!r.ok)throw Error("Photon "+r.status);const d=await r.json();results=(d.features||[]).map(f=>({name:f.properties?.name||f.properties?.street||"Local sem nome",detail:[f.properties?.city||f.properties?.town||f.properties?.village||f.properties?.county,f.properties?.state,f.properties?.country].filter(Boolean).join(", "),city:[f.properties?.city||f.properties?.town||f.properties?.village||f.properties?.county,f.properties?.state].filter(Boolean).join(" - "),coordinates:f.geometry?.coordinates}))}catch(primary){const r=await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&accept-language=pt-BR&q="+encodeURIComponent(term),{headers:{Accept:"application/json"}});if(!r.ok)throw Error("Busca alternativa "+r.status);const d=await r.json();results=d.map(x=>{const a=x.address||{},city=a.city||a.town||a.village||a.municipality||a.county||"",state=a.state||"";return{name:x.name||x.display_name?.split(",")[0]||"Local encontrado",detail:[city,state,a.country].filter(Boolean).join(", "),city:[city,state].filter(Boolean).join(" - "),coordinates:[Number(x.lon),Number(x.lat)]}})}if(request!==geocodeRequest)return;if(!results.length){box.innerHTML='<div class="location-search-status">Nenhum local encontrado. Tente incluir a cidade ou o estado.</div>';return}box.innerHTML="";results.forEach(result=>{const b=document.createElement("button");b.type="button";b.className="location-suggestion";b.innerHTML="<strong></strong><small></small>";b.querySelector("strong").textContent=result.name;b.querySelector("small").textContent=result.detail||"Local encontrado";b.addEventListener("click",()=>{const c=result.coordinates;if(!c||!Number.isFinite(c[0])||!Number.isFinite(c[1]))return;selectedPoint={lat:c[1],lng:c[0]};$("placeName").value=result.name;$("placeCity").value=result.city||"";$("selectedLocationText").textContent="✓ "+[result.name,result.detail].filter(Boolean).join(" — ");box.innerHTML="";map.setView([c[1],c[0]],15);L.circleMarker([c[1],c[0]],{radius:9,color:"#526b59",fillColor:"#fff",fillOpacity:1,weight:4}).addTo(map).bindPopup(result.name).openPopup()});box.appendChild(b)})}catch(e){console.error(e);if(request===geocodeRequest)box.innerHTML='<div class="location-search-status">Não foi possível consultar os serviços de localização. Tente novamente.</div>'}}
async function guarded(action){if(syncBusy)return;syncBusy=true;try{setSyncStatus("Salvando na nuvem…");await action();cacheLocal();renderAll();setSyncStatus("Sincronizado com a família")}catch(e){console.error(e);setSyncStatus("Erro ao sincronizar: "+(e.message||"verifique as tabelas e permissões"),true);alert("Não foi possível sincronizar com o Supabase.\n\n"+(e.message||e.details||"Verifique as configurações e políticas do banco."))}finally{syncBusy=false}}
$("placeName").addEventListener("input",e=>{selectedPoint=null;$("selectedLocationText").textContent="Selecione um dos resultados para marcar o local no mapa.";clearTimeout(geocodeTimer);geocodeTimer=setTimeout(()=>searchLocation(e.target.value),550)});
$("editFamilyButton").addEventListener("click",()=>{renderFamilyEditor();$("familyDialog").showModal()});
$("familyForm").addEventListener("submit",e=>{e.preventDefault();$("familyEditor").querySelectorAll("[data-family-name]").forEach(input=>family[Number(input.dataset.familyName)].name=input.value.trim()||"Familiar");guarded(async()=>{await saveFamilyCloud();$("familyDialog").close();if(currentPlaceId)renderFamily()})});
$("addPlaceButton").addEventListener("click",()=>openPlaceForm());$("searchPlaces").addEventListener("input",e=>{searchTerm=e.target.value.toLowerCase().trim();renderList()});$("clearSearch").addEventListener("click",()=>{$("searchPlaces").value="";searchTerm="";renderList()});
$("placeForm").addEventListener("submit",e=>{e.preventDefault();$("placeError").textContent="";if(!selectedPoint){$("placeError").textContent="Pesquise o nome do local e selecione uma das sugestões.";return}const id=$("placeDialog").dataset.editId,existing=places.find(p=>p.id===id),p={id:id||crypto.randomUUID(),name:$("placeName").value.trim(),date:$("placeDate").value,city:$("placeCity").value.trim(),description:$("placeDescription").value.trim(),lat:selectedPoint.lat,lng:selectedPoint.lng,photos:existing?.photos||[]};guarded(async()=>{await savePlaceCloud(p);if(existing)places=places.map(x=>x.id===id?p:x);else places.push(p);$("placeDialog").close();map.setView([p.lat,p.lng],14);if(!id)openAlbum(p.id)})});
$("photoInput").addEventListener("change",e=>{const files=[...e.target.files||[]].filter(f=>f.type.startsWith("image/"));if(!files.length)return;pendingPhotoFiles=files;nextPhotoCaption()});
function nextPhotoCaption(){$("newPhotoCaption").value="";$("photoCaptionDialog").showModal()}
$("photoCaptionForm").addEventListener("submit",e=>{e.preventDefault();const file=pendingPhotoFiles.shift(),caption=$("newPhotoCaption").value.trim(),p=places.find(x=>x.id===currentPlaceId);$("photoCaptionDialog").close();if(file&&p)guarded(async()=>{await savePhotoCloud(p,file,caption);renderSlide();if(pendingPhotoFiles.length)nextPhotoCaption();else $("photoInput").value=""})});
$("previousPhoto").addEventListener("click",()=>{const p=places.find(x=>x.id===currentPlaceId);if(!p?.photos?.length)return;currentPhotoIndex=(currentPhotoIndex-1+p.photos.length)%p.photos.length;renderSlide()});$("nextPhoto").addEventListener("click",()=>{const p=places.find(x=>x.id===currentPlaceId);if(!p?.photos?.length)return;currentPhotoIndex=(currentPhotoIndex+1)%p.photos.length;renderSlide()});
$("editPlaceButton").addEventListener("click",()=>{const p=places.find(x=>x.id===currentPlaceId);if(p){$("albumDialog").close();openPlaceForm(p)}});
$("deletePlaceButton").addEventListener("click",()=>{if(!confirm("Excluir este lugar e todas as fotos deste álbum?"))return;const id=currentPlaceId,p=places.find(x=>x.id===id);guarded(async()=>{const paths=(p?.photos||[]).map(x=>x.path).filter(Boolean);if(paths.length){const r=await db.storage.from(PHOTO_BUCKET).remove(paths);if(r.error)throw r.error}const {error}=await db.from("trips").delete().eq("id",id);if(error)throw error;places=places.filter(x=>x.id!==id);$("albumDialog").close()})});
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>$(b.dataset.close).close()));document.querySelectorAll("dialog").forEach(d=>d.addEventListener("click",e=>{if(e.target===d)d.close()}));
function initMap(){map=L.map("map",{zoomControl:true}).setView([-22.9056,-47.0608],11);L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);renderMarkers();if(places.length)fitPlaces()}
async function start(){initMap();renderAll();try{await migrateLocalData();await loadCloud()}catch(e){console.error("Falha na inicialização do Supabase",e);setSyncStatus("Falha na conexão: "+(e.message||"verifique SQL e permissões"),true)}}
start();
setInterval(async()=>{if(document.visibilityState==="visible"&&!syncBusy){try{await loadCloud()}catch(e){console.warn("Atualização automática falhou",e)}}},20000);
