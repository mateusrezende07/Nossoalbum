/* Nosso Álbum — protótipo inicial.
   Nesta etapa os dados ficam neste navegador (localStorage).
   A sincronização familiar e o armazenamento permanente de fotos serão ligados ao banco na próxima etapa. */
const STORAGE_KEY="nosso-album-v1";
const DEFAULT_FAMILY=[{name:"Pessoa 1",emoji:"👨🏻",photo:""},{name:"Pessoa 2",emoji:"👩🏻",photo:""},{name:"Pessoa 3",emoji:"🧒🏻",photo:""},{name:"Pessoa 4",emoji:"👧🏻",photo:""}];
const FAMILY_KEY="nosso-album-family-v1";
let family=loadFamily();
function loadFamily(){try{const saved=JSON.parse(localStorage.getItem(FAMILY_KEY)||"null");return Array.isArray(saved)&&saved.length===4?saved:DEFAULT_FAMILY.map(p=>({...p}))}catch{return DEFAULT_FAMILY.map(p=>({...p}))}}
function saveFamily(){localStorage.setItem(FAMILY_KEY,JSON.stringify(family))}
function familyAvatar(person,className=""){return person.photo?'<img class="'+className+'" src="'+person.photo+'" alt="'+escapeHTML(person.name)+'">':'<span class="'+className+' avatar-fallback">'+person.emoji+'</span>'}
function renderFamilyEditor(){
 const editor=$("familyEditor");
 editor.innerHTML=family.map((person,index)=>'<div class="family-edit-row"><div class="family-edit-avatar">'+familyAvatar(person,"family-preview")+'</div><div class="family-edit-fields"><label>Nome<input type="text" maxlength="45" data-family-name="'+index+'" value="'+escapeHTML(person.name)+'" required></label><label class="family-photo-picker">Escolher foto<input type="file" accept="image/*" data-family-photo="'+index+'"><span>Selecionar imagem</span></label></div></div>').join("");
 editor.querySelectorAll("[data-family-photo]").forEach(input=>input.addEventListener("change",async event=>{
  const file=event.target.files?.[0];if(!file)return;
  if(!file.type.startsWith("image/")){alert("Escolha um arquivo de imagem.");return}
  try{family[Number(input.dataset.familyPhoto)].photo=await compressFamilyPhoto(file);renderFamilyEditor()}catch(error){alert("Não foi possível carregar essa foto. Tente outra imagem.")}
 }));
}
function compressFamilyPhoto(file){return new Promise((resolve,reject)=>{
 const reader=new FileReader();reader.onerror=reject;
 reader.onload=()=>{const image=new Image();image.onerror=reject;
  image.onload=()=>{const canvas=document.createElement("canvas");const size=320;const scale=Math.min(1,size/Math.max(image.width,image.height));canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale);canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);resolve(canvas.toDataURL("image/jpeg",.78))};
  image.src=reader.result;
 };reader.readAsDataURL(file);
})}
const $=id=>document.getElementById(id);
let places=loadPlaces(),map,markers=[],selectedPoint=null,currentPlaceId=null,currentPhotoIndex=0,pendingPhotoFiles=[],searchTerm="";
function loadPlaces(){try{return JSON.parse(localStorage.getItem(STORAGE_KEY)||"[]")}catch{return []}}
function savePlaces(){localStorage.setItem(STORAGE_KEY,JSON.stringify(places));renderAll()}
function escapeHTML(value=""){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function initMap(){map=L.map("map",{zoomControl:true}).setView([-22.9056,-47.0608],11);L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);renderMarkers();if(places.length)fitPlaces()}
function markerIcon(){
 const avatars=family.map((p,i)=>'<span class="marker-person marker-person-'+i+'" title="'+escapeHTML(p.name)+'"><span class="marker-head"><span class="marker-face-fallback">'+(p.emoji||"🙂")+'</span>'+(p.photo?'<img class="marker-face-photo" src="'+p.photo+'" alt="'+escapeHTML(p.name)+'" onerror="this.style.display=\'none\'">':"")+'</span><span class="marker-body"></span></span>').join("");
 return L.divIcon({className:"memory-marker",html:'<div class="marker-wrap"><div class="avatar-cluster">'+avatars+'</div><div class="marker-pin"></div></div>',iconSize:[100,91],iconAnchor:[50,58]})
}
function renderMarkers(){if(!map)return;markers.forEach(m=>map.removeLayer(m));markers=[];places.forEach(place=>{if(!Number.isFinite(place.lat)||!Number.isFinite(place.lng))return;const marker=L.marker([place.lat,place.lng],{icon:markerIcon(),title:place.name}).addTo(map);marker.on("click",()=>openAlbum(place.id));markers.push(marker)})}
function fitPlaces(){if(!places.length)return;const points=places.filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lng)).map(p=>[p.lat,p.lng]);if(points.length)map.fitBounds(points,{padding:[60,60],maxZoom:13})}
function renderList(){const list=$("placeList");const filtered=places.filter(p=>(p.name+" "+(p.city||"")).toLowerCase().includes(searchTerm));if(!filtered.length){list.innerHTML='<div class="empty-list"><span>🗺️</span><p>'+(places.length?"Nenhum lugar encontrado.":"Nosso mapa está esperando a primeira aventura.")+'</p><button class="text-button" id="firstPlaceButton" type="button">Adicionar '+(places.length?"um lugar":"primeiro lugar")+' →</button></div>';$("firstPlaceButton").addEventListener("click",openPlaceForm);return}list.innerHTML=filtered.slice().sort((a,b)=>(b.date||"").localeCompare(a.date||"")).map(p=>{const cover=p.photos?.[0]?.data;return '<article class="place-item" data-place-id="'+p.id+'"><div class="place-thumb">'+(cover?'<img src="'+cover+'" alt="">':'✧')+'</div><div class="place-info"><strong>'+escapeHTML(p.name)+'</strong><small>'+escapeHTML(p.city||formatDate(p.date)||"Memória da família")+'</small><small class="place-photo-count">'+(p.photos?.length||0)+' fotografia(s)</small></div></article>'}).join("");list.querySelectorAll("[data-place-id]").forEach(el=>el.addEventListener("click",()=>{const p=places.find(x=>x.id===el.dataset.placeId);if(p){map.setView([p.lat,p.lng],14);openAlbum(p.id)}}))}
function renderAll(){if(!map)return;renderList();renderMarkers();$("placeCount").textContent=places.length;$("photoCount").textContent=places.reduce((n,p)=>n+(p.photos?.length||0),0)}
function formatDate(date){if(!date)return"";const [y,m,d]=date.split("-");return d+"/"+m+"/"+y}
function openPlaceForm(place=null){$("placeForm").reset();$("placeError").textContent="";$("locationSuggestions").innerHTML="";selectedPoint=place?{lat:place.lat,lng:place.lng}:null;$("placeName").value=place?.name||"";$("placeDate").value=place?.date||new Date().toISOString().slice(0,10);$("placeCity").value=place?.city||"";$("placeDescription").value=place?.description||"";$("selectedLocationText").textContent=selectedPoint?"Localização salva no mapa. Você pode pesquisar outro local se quiser.":"Digite o nome do local e selecione uma sugestão."; $("placeDialog").dataset.editId=place?.id||"";$("placeDialog").showModal()}
function openAlbum(id){const place=places.find(p=>p.id===id);if(!place)return;currentPlaceId=id;currentPhotoIndex=0;$("albumTitle").textContent=place.name;$("albumMeta").textContent=[place.city,formatDate(place.date)].filter(Boolean).join(" · ")||"Uma lembrança da família";$("albumDescription").textContent=place.description||"";renderSlide();renderFamily();$("albumDialog").showModal()}
function renderSlide(){const place=places.find(p=>p.id===currentPlaceId);if(!place)return;const photos=place.photos||[];const photo=photos[currentPhotoIndex];if(!photo){$("slideshow").innerHTML='<div class="slide-empty"><span>📷</span><p>Adicione fotos para montar este álbum.</p></div>';$("slideCounter").textContent="0 / 0";$("photoCaption").textContent="";return}$("slideshow").innerHTML='<img src="'+photo.data+'" alt="'+escapeHTML(photo.caption||"Foto da viagem")+'">';$("slideCounter").textContent=(currentPhotoIndex+1)+" / "+photos.length;$("photoCaption").textContent=photo.caption||""}
function renderFamily(){const el=$("albumFamily");el.innerHTML='<span>QUEM ESTAVA NESSA MEMÓRIA</span>'+family.map(p=>'<div class="family-person">'+familyAvatar(p,"family-person-photo")+escapeHTML(p.name)+'</div>').join("")}
function openPhotoCaption(file){pendingPhotoFiles.push(file);$("newPhotoCaption").value="";$("photoCaptionDialog").showModal()}
function addPhoto(file,caption){const place=places.find(p=>p.id===currentPlaceId);if(!place)return;const reader=new FileReader();reader.onload=()=>{place.photos=place.photos||[];place.photos.push({id:crypto.randomUUID(),data:reader.result,caption});currentPhotoIndex=place.photos.length-1;savePlaces();renderSlide();};reader.readAsDataURL(file)}
let geocodeTimer=null;let geocodeRequest=0;
async function searchLocation(query){
  const request=++geocodeRequest;
  const box=$("locationSuggestions");
  const term=query.trim();
  if(term.length<3){box.innerHTML="";return}
  box.innerHTML='<div class="location-search-status">Procurando locais...</div>';
  try{
    let results=[];
    // Serviço principal: Photon (OpenStreetMap).
    try{
      const url="https://photon.komoot.io/api/?q="+encodeURIComponent(term)+"&limit=6&lang=pt";
      const response=await fetch(url,{headers:{Accept:"application/json"}});
      if(!response.ok)throw new Error("Photon HTTP "+response.status);
      const data=await response.json();
      results=(data.features||[]).map(feature=>({
        name:feature.properties?.name||feature.properties?.street||"Local sem nome",
        detail:[feature.properties?.city||feature.properties?.town||feature.properties?.village||feature.properties?.county,feature.properties?.state,feature.properties?.country].filter(Boolean).join(", "),
        city:[feature.properties?.city||feature.properties?.town||feature.properties?.village||feature.properties?.county,feature.properties?.state].filter(Boolean).join(" - "),
        coordinates:feature.geometry?.coordinates
      }));
    }catch(primaryError){
      console.warn("Photon indisponível; tentando serviço alternativo.",primaryError);
      // Alternativa para quando o Photon estiver indisponível.
      const fallbackUrl="https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&accept-language=pt-BR&q="+encodeURIComponent(term);
      const fallbackResponse=await fetch(fallbackUrl,{headers:{Accept:"application/json"}});
      if(!fallbackResponse.ok)throw new Error("Busca alternativa HTTP "+fallbackResponse.status);
      const fallbackData=await fallbackResponse.json();
      results=(fallbackData||[]).map(item=>{
        const a=item.address||{};
        const city=a.city||a.town||a.village||a.municipality||a.county||"";
        const state=a.state||"";
        return {
          name:item.name||item.display_name?.split(",")[0]||"Local encontrado",
          detail:[city,state,a.country].filter(Boolean).join(", "),
          city:[city,state].filter(Boolean).join(" - "),
          coordinates:[Number(item.lon),Number(item.lat)]
        };
      });
    }
    if(request!==geocodeRequest)return;
    if(!results.length){
      box.innerHTML='<div class="location-search-status">Nenhum local encontrado. Tente incluir a cidade ou o estado.</div>';
      return;
    }
    box.innerHTML="";
    results.forEach(result=>{
      const button=document.createElement("button");
      button.type="button";
      button.className="location-suggestion";
      button.innerHTML='<strong></strong><small></small>';
      button.querySelector("strong").textContent=result.name;
      button.querySelector("small").textContent=result.detail||"Local encontrado";
      button.addEventListener("click",()=>{
        const coords=result.coordinates;
        if(!coords||!Number.isFinite(coords[0])||!Number.isFinite(coords[1]))return;
        selectedPoint={lat:coords[1],lng:coords[0]};
        $("placeName").value=result.name;
        $("placeCity").value=result.city||"";
        $("selectedLocationText").textContent="✓ "+[result.name,result.detail].filter(Boolean).join(" — ");
        box.innerHTML="";
        map.setView([selectedPoint.lat,selectedPoint.lng],15);
        L.circleMarker([selectedPoint.lat,selectedPoint.lng],{radius:9,color:"#526b59",fillColor:"#ffffff",fillOpacity:1,weight:4}).addTo(map).bindPopup(result.name).openPopup();
      });
      box.appendChild(button);
    });
  }catch(error){
    console.error("Erro ao pesquisar localização:",error);
    if(request===geocodeRequest)box.innerHTML='<div class="location-search-status">Não foi possível consultar os serviços de localização. Tente novamente em instantes ou informe o nome do local junto com a cidade.</div>';
  }
}
$("placeName").addEventListener("input",e=>{selectedPoint=null;$("selectedLocationText").textContent="Selecione um dos resultados para marcar o local no mapa." ;clearTimeout(geocodeTimer);geocodeTimer=setTimeout(()=>searchLocation(e.target.value),550)});
$("editFamilyButton").addEventListener("click",()=>{renderFamilyEditor();$("familyDialog").showModal()});
$("familyForm").addEventListener("submit",event=>{event.preventDefault();$("familyEditor").querySelectorAll("[data-family-name]").forEach(input=>{family[Number(input.dataset.familyName)].name=input.value.trim()||"Familiar"});saveFamily();$("familyDialog").close();renderAll();if(currentPlaceId)renderFamily()});
$("addPlaceButton").addEventListener("click",()=>openPlaceForm());$("searchPlaces").addEventListener("input",e=>{searchTerm=e.target.value.toLowerCase().trim();renderList()});$("clearSearch").addEventListener("click",()=>{$("searchPlaces").value="";searchTerm="";renderList()});$("placeForm").addEventListener("submit",e=>{e.preventDefault();$("placeError").textContent="";if(!selectedPoint){$("placeError").textContent="Pesquise o nome do local e selecione uma das sugestões para marcar a localização.";return}const id=$("placeDialog").dataset.editId;const existing=places.find(p=>p.id===id);const place={id:id||crypto.randomUUID(),name:$("placeName").value.trim(),date:$("placeDate").value,city:$("placeCity").value.trim(),description:$("placeDescription").value.trim(),lat:selectedPoint.lat,lng:selectedPoint.lng,photos:existing?.photos||[]};if(existing)places=places.map(p=>p.id===id?place:p);else places.push(place);$("placeDialog").close();savePlaces();map.setView([place.lat,place.lng],14);if(!id)openAlbum(place.id)});
$("photoInput").addEventListener("change",e=>{const files=[...e.target.files||[]];if(!files.length)return;let index=0;const next=()=>{if(index>=files.length){e.target.value="";return}const file=files[index++];if(!file.type.startsWith("image/")){next();return}pendingPhotoFiles=[file];$("newPhotoCaption").value="";$("photoCaptionDialog").showModal();$("photoCaptionForm").dataset.batch="true"};next()});
$("photoCaptionForm").addEventListener("submit",e=>{e.preventDefault();const caption=$("newPhotoCaption").value.trim();const file=pendingPhotoFiles.shift();if(file)addPhoto(file,caption);$("photoCaptionDialog").close();if($("photoCaptionForm").dataset.batch==="true"&&$("photoInput").files.length){const remaining=[...$("photoInput").files].slice(1);if(remaining.length){$("photoInput").value="";const dt=new DataTransfer();remaining.forEach(f=>dt.items.add(f));$("photoInput").files=dt.files;$("photoInput").dispatchEvent(new Event("change"))}else delete $("photoCaptionForm").dataset.batch}else delete $("photoCaptionForm").dataset.batch});
$("previousPhoto").addEventListener("click",()=>{const p=places.find(x=>x.id===currentPlaceId);if(!p?.photos?.length)return;currentPhotoIndex=(currentPhotoIndex-1+p.photos.length)%p.photos.length;renderSlide()});$("nextPhoto").addEventListener("click",()=>{const p=places.find(x=>x.id===currentPlaceId);if(!p?.photos?.length)return;currentPhotoIndex=(currentPhotoIndex+1)%p.photos.length;renderSlide()});
$("editPlaceButton").addEventListener("click",()=>{const p=places.find(x=>x.id===currentPlaceId);if(p){$("albumDialog").close();openPlaceForm(p)}});$("deletePlaceButton").addEventListener("click",()=>{if(!confirm("Excluir este lugar e todas as fotos deste álbum?"))return;places=places.filter(p=>p.id!==currentPlaceId);$("albumDialog").close();savePlaces()});
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>$(b.dataset.close).close()));document.querySelectorAll("dialog").forEach(d=>d.addEventListener("click",e=>{if(e.target===d)d.close()}));
initMap();renderAll();
