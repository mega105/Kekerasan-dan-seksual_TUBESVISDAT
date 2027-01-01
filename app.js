/* UnSilenced — adapted from Adrian's original SDMX parser, Leaflet map,
   country pairing, year controls and Chart.js dashboard. */
"use strict";
const DATA_URL = "https://sdmx.data.unicef.org/ws/public/sdmxapi/rest/data/UNICEF,PT,1.0/all?format=sdmx-json";
const WORLD_MAP_URL = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson";
const SNAPSHOT_URL = "data/unicef-pt-snapshot.json";
const LOCAL_MAP_URL = "data/world-countries.geojson";
const SNAPSHOT_DATE = "2026-12-30";
const INDICATORS = {
  femaleChildSexualViolence: "PT_F_18-29_SX-V_AGE-18",
  maleChildSexualViolence: "PT_M_18-29_SX-V_AGE-18",
};
const MAP_INDICATORS = {
  femaleChildSexualViolence: {
    indicator: INDICATORS.femaleChildSexualViolence,
    label: "Female",
    description: "Women aged 18–29 who reported experiencing sexual violence before age 18.",
  },
  maleChildSexualViolence: {
    indicator: INDICATORS.maleChildSexualViolence,
    label: "Male",
    description: "Men aged 18–29 who reported experiencing sexual violence before age 18.",
  },
};
const PALETTE = { blue:"#397fa9", deep:"#236b98", light:"#92bed5", grid:"#e3edf3", muted:"#45677d", navy:"#153b57" };
const $=(id)=>document.getElementById(id);
const text=(id,value)=>{const el=$(id);if(el)el.textContent=String(value);};
const yearFilter=$("year-filter"), countryFilter=$("country-filter");
const timelineSlider=$("timeline-slider"), timelinePlay=$("timeline-play"), refreshButton=$("refresh-button");
const apiChip=document.querySelector(".api-chip");
const charts=new Map();
const REDUCED_MOTION=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let records=[], currentRows=[], rowsByArea=new Map(), map=null, worldLayer=null, featureLayers=new Map();
let activeMapIndicator="femaleChildSexualViolence", selectedAreaCode=null, hoveredAreaCode=null;
let timelineYears=[], playbackTimer=null, activeStoryStep=0, storyGlobal=null, storyCountry=null;
let loading=false, dataOrigin="none", mapLoading=false;
const CHART_CANVAS_IDS=["girls-chart","sex-comparison-chart","coverage-chart"];

// ---------- Educational carousel ----------
const TOPICS=[
  {title:"The right to safety",desc:"Every child deserves protection.",position:"0% 0%"},
  {title:"Contact sexual violence",desc:"Understanding bodily autonomy.",position:"50% 0%"},
  {title:"Non-contact sexual violence",desc:"Harm can occur without physical contact.",position:"100% 0%"},
  {title:"Online sexual exploitation",desc:"Child protection in digital spaces.",position:"0% 100%"},
  {title:"A voice to be heard",desc:"Listening, awareness, and support.",position:"50% 100%"},
];
let activeTopic=0;
function renderCarousel(){
  const track=$("hero-cards"), dots=$("carousel-dots");
  track.replaceChildren();
  for(const offset of [-2,-1,0,1,2]){
    const i=(activeTopic+offset+TOPICS.length)%TOPICS.length,t=TOPICS[i];
    const card=document.createElement("button");card.type="button";card.className="topic-card";card.dataset.offset=String(offset);
    card.setAttribute("aria-label",t.title+", "+t.desc);card.setAttribute("aria-pressed",String(offset===0));
    const art=document.createElement("span");art.className="topic-art";art.style.setProperty("--position",t.position);art.setAttribute("aria-hidden","true");
    const copy=document.createElement("span");copy.className="topic-copy";
    const title=document.createElement("strong");title.textContent=t.title;const desc=document.createElement("small");desc.textContent=t.desc;copy.append(title,desc);
    card.append(art,copy);card.addEventListener("click",()=>{activeTopic=i;renderCarousel();track.querySelector('[data-offset="0"]')?.focus({preventScroll:true});});track.append(card);
  }
  dots.replaceChildren();
  TOPICS.forEach((topic,i)=>{
    const btn=document.createElement("button");btn.type="button";btn.className="carousel-dot";
    btn.setAttribute("aria-label","Show "+topic.title);btn.setAttribute("aria-current",String(i===activeTopic));
    btn.addEventListener("click",()=>{activeTopic=i;renderCarousel();dots.children[i]?.focus({preventScroll:true});});dots.append(btn);
  });
}
function moveTopic(delta){activeTopic=(activeTopic+delta+TOPICS.length)%TOPICS.length;renderCarousel();}

function setupCarousel() {
  renderCarousel();

  $("carousel-prev").addEventListener("click", () => {
    moveTopic(-1);
  });

  $("carousel-next").addEventListener("click", () => {
    moveTopic(1);
  });

  const track = $("hero-cards");

  let start = null;
  let suppressClickUntil = 0;

  // Detect mouse drag or touch swipe
  track.addEventListener("pointerdown", e => {
    if (!e.isPrimary || e.button !== 0) return;

    start = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY
    };
  });

  window.addEventListener("pointermove", e => {
    if (!start || e.pointerId !== start.id) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    track.classList.toggle(
      "is-dragging",
      Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)
    );
  });

  function finishDrag(e, cancelled = false) {
    if (!start || e.pointerId !== start.id) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    start = null;

    track.classList.remove("is-dragging");

    if (
      !cancelled &&
      Math.abs(dx) > 40 &&
      Math.abs(dx) > Math.abs(dy)
    ) {
      suppressClickUntil = Date.now() + 350;

      moveTopic(dx < 0 ? 1 : -1);
    }
  }

  window.addEventListener("pointerup", e => {
    finishDrag(e);
  });

  window.addEventListener("pointercancel", e => {
    finishDrag(e, true);
  });

  // Prevent accidental clicks after dragging
  track.addEventListener("click", e => {
    if (
      Date.now() < suppressClickUntil &&
      e.detail !== 0
    ) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);

  // Keyboard navigation
  track.addEventListener("keydown", e => {
    if (
      e.key !== "ArrowLeft" &&
      e.key !== "ArrowRight"
    ) return;

    e.preventDefault();

    moveTopic(e.key === "ArrowLeft" ? -1 : 1);

    track
      .querySelector('[data-offset="0"]')
      ?.focus({ preventScroll: true });
  });
}

// ---------- SDMX data (preserved and extended from Adrian's implementation) ----------
function readValue(dimension,index){
  const v=dimension?.values?.[index];if(!v)throw new Error("Missing SDMX dimension value: "+(dimension?.id??"unknown"));return v;
}
function attributeValue(attributes,id,values,offset=0){
  const idx=attributes?.findIndex(a=>a.id===id)??-1;
  if(idx<0||values?.[idx+offset]===null||values?.[idx+offset]===undefined)return "";
  const selected=attributes[idx]?.values?.[values[idx+offset]];
  return selected?.name??selected?.id??"";
}
function parseObservations(payload){
  const data=payload?.data,dataset=data?.dataSets?.[0],seriesDimensions=data?.structure?.dimensions?.series;
  const timeDimension=data?.structure?.dimensions?.observation?.find(d=>d.id==="TIME_PERIOD");
  if(!dataset?.series||!Array.isArray(seriesDimensions)||!timeDimension?.values)throw new Error("Unexpected UNICEF SDMX response format.");
  const dimensionIndexes=Object.fromEntries(seriesDimensions.map((d,i)=>[d.id,i]));
  const required=["REF_AREA","INDICATOR","SEX","AGE","EDUCATION_LEVEL","WEALTH_QUINTILE","RESIDENCE","NUMBER_CHLD"];
  for(const id of required)if(!Number.isInteger(dimensionIndexes[id]))throw new Error("Missing SDMX dimension "+id);
  const wanted=new Set(Object.values(INDICATORS)),obsAttrs=data.structure.attributes?.observation??[],seriesAttrs=data.structure.attributes?.series??[];
  const result=[];
  for(const [key,series] of Object.entries(dataset.series)){
    const indexes=key.split(":").map(Number);
    if(indexes.length!==seriesDimensions.length||indexes.some(i=>!Number.isInteger(i)))throw new Error("Invalid SDMX series key.");
    const get=id=>readValue(seriesDimensions[dimensionIndexes[id]],indexes[dimensionIndexes[id]]);
    const indicator=get("INDICATOR");if(!wanted.has(indicator.id))continue;
    const area=get("REF_AREA"),dimensions=Object.fromEntries(required.map(id=>[id,get(id).id]));
    for(const [timeIndex,obs] of Object.entries(series.observations??{})){
      const period=readValue(timeDimension,Number(timeIndex)),raw=obs?.[0];
      // Number(null) would incorrectly turn missing observations into zero.
      if(raw===null||raw===undefined||String(raw).trim()==="")continue;
      const value=Number(raw),year=Number(period.id);
      if(!Number.isFinite(value)||value<0||value>100||!Number.isInteger(year))continue;
      result.push({areaCode:area.id,areaName:area.name||area.id,indicator:indicator.id,indicatorName:indicator.name||indicator.id,...dimensions,year,value,
        source:attributeValue(obsAttrs,"DATA_SOURCE",obs,1),
        note:attributeValue(obsAttrs,"OBS_FOOTNOTE",obs,1),
        status:attributeValue(obsAttrs,"OBS_STATUS",obs,1),
        coverageTime:attributeValue(obsAttrs,"COVERAGE_TIME",obs,1),
        seriesNote:attributeValue(seriesAttrs,"SERIES_FOOTNOTE",series.attributes),
        sourceLink:attributeValue(seriesAttrs,"SOURCE_LINK",series.attributes)});
    }
  }
  if(!result.length)throw new Error("No observations matched our two indicator codes.");
  return result;
}
function isCountry(row){return /^[A-Z]{3}$/.test(row.areaCode);} // excludes regional/SDG aggregate codes in PT
function isTotalBreakdown(row){
  // The F/M distinction is encoded in INDICATOR; SEX is _T for these observations.
  return row.AGE==="Y18T29"&&row.SEX==="_T"&&["EDUCATION_LEVEL","WEALTH_QUINTILE","RESIDENCE","NUMBER_CHLD"].every(k=>row[k]==="_T");
}
function getSelectedYear(){return yearFilter.value==="latest"?null:Number(yearFilter.value);}
function getActiveMapMetric(){return MAP_INDICATORS[activeMapIndicator];}
function getCountryRows(indicator,selectedYear){
  const eligible=records.filter(r=>r.indicator===indicator&&isCountry(r)&&isTotalBreakdown(r)&&(selectedYear===null||r.year===selectedYear));
  const latestByArea=new Map();
  for(const row of eligible){const prev=latestByArea.get(row.areaCode);if(!prev||row.year>prev.year)latestByArea.set(row.areaCode,row);}
  return [...latestByArea.values()];
}
function groupByAreaAndYear(indicator,selectedYear){
  const result=new Map();
  for(const row of records){
    if(row.indicator!==indicator||!isCountry(row)||!isTotalBreakdown(row)||(selectedYear!==null&&row.year!==selectedYear))continue;
    const group=result.get(row.areaCode)??new Map();group.set(row.year,row);result.set(row.areaCode,group);
  }
  return result;
}
function getPairedRows(selectedYear){
  const first=groupByAreaAndYear(INDICATORS.femaleChildSexualViolence,selectedYear);
  const second=groupByAreaAndYear(INDICATORS.maleChildSexualViolence,selectedYear),pairs=[];
  for(const [code,fByYear] of first){
    const mByYear=second.get(code);if(!mByYear)continue;
    const years=[...fByYear.keys()].filter(year=>mByYear.has(year)).sort((a,b)=>b-a);
    if(!years.length)continue;const year=years[0],f=fByYear.get(year),m=mByYear.get(year);
    pairs.push({areaCode:code,areaName:f.areaName,year,first:f.value,second:m.value,female:f,male:m});
  }
  return pairs.sort((a,b)=>a.areaName.localeCompare(b.areaName));
}
function getCoverage(){
  const rows=records.filter(r=>isCountry(r)&&isTotalBreakdown(r));
  if(!rows.length)return [];
  const start=Math.min(...rows.map(r=>r.year)),end=Math.max(...rows.map(r=>r.year));
  return Array.from({length:end-start+1},(_,i)=>{
    const year=start+i;return {year,
      female:new Set(rows.filter(r=>r.year===year&&r.indicator===INDICATORS.femaleChildSexualViolence).map(r=>r.areaCode)).size,
      male:new Set(rows.filter(r=>r.year===year&&r.indicator===INDICATORS.maleChildSexualViolence).map(r=>r.areaCode)).size};
  });
}
function formatPercent(v){return Number.isFinite(v)?new Intl.NumberFormat("en",{maximumFractionDigits:1}).format(v)+"%":"—";}
function formatCount(v){return Number.isFinite(v)?new Intl.NumberFormat("en").format(v):"—";}

// ---------- Proportional human pictograms and scrollytelling ----------
function createPeopleGrid(svg,prefix){
  const ns="http://www.w3.org/2000/svg",make=(tag,attrs)=>{const el=document.createElementNS(ns,tag);for(const [key,val] of Object.entries(attrs))el.setAttribute(key,val);return el;};
  const defs=make("defs",{});svg.append(defs);
  const shape=(css)=>{const g=make("g",{class:css});g.append(make("circle",{cx:10,cy:4.4,r:3.4}),make("path",{d:"M5.5 10 Q10 7.4 14.5 10 L16.1 15.4 L13.9 16.2 L12.9 14.8 L12.9 21 L10.8 21 L10.1 16.6 L9.3 21 L7.2 21 L7.2 14.8 L6.1 16.2 L3.9 15.4 Z"}));return g;};
  for(let i=0;i<100;i++){
    const person=make("g",{transform:"translate("+((i%10)*20)+" "+(Math.floor(i/10)*22)+")"});
    const clip=make("clipPath",{id:prefix+"-clip-"+i});const rect=make("rect",{x:0,y:0,width:0,height:22});rect.dataset.personIndex=String(i);clip.append(rect);defs.append(clip);
    const base=shape("person-base"),fill=shape("person-fill");fill.setAttribute("clip-path","url(#"+prefix+"-clip-"+i+")");person.append(base,fill);svg.append(person);
  }
}
function updatePeople(svg,value,label){
  const valid=Number.isFinite(value);const p=valid?Math.max(0,Math.min(100,value)):0;
  for(const rect of svg.querySelectorAll("[data-person-index]")){
    const fraction=Math.max(0,Math.min(1,p-Number(rect.dataset.personIndex)));rect.setAttribute("width",String(20*fraction));
  }
  svg.setAttribute("aria-label",valid?formatPercent(p)+" proportional illustration. "+label+" Each person represents one percentage point.":"No observation available.");
}
function selectStoryData(){
  const global=records.filter(r=>r.areaCode==="UNSDG_REGION_GLOBAL"&&r.indicator===INDICATORS.femaleChildSexualViolence&&isTotalBreakdown(r)).sort((a,b)=>b.year-a.year);
  storyGlobal=global[0]??null;
  const country=records.filter(r=>r.areaCode==="GEO"&&r.indicator===INDICATORS.femaleChildSexualViolence&&isTotalBreakdown(r)).sort((a,b)=>b.year-a.year);
  storyCountry=country[0]??null;
  text("global-number",formatPercent(storyGlobal?.value));
  text("global-description",storyGlobal?"UNICEF’s estimated prevalence among women aged 18–29 worldwide who experienced sexual violence before age 18.":"No global estimate is available in the loaded data.");
  text("global-context",storyGlobal?"Reference year "+storyGlobal.year+" · Data reference period "+(storyGlobal.coverageTime||"not specified")+". Not a count of child survivors. "+(storyGlobal.status?"Status: "+storyGlobal.status+".":""):"");
  text("country-story-number",formatPercent(storyCountry?.value));
  text("country-story-description",storyCountry?storyCountry.areaName+" · "+storyCountry.year+" survey of women aged 18–29 about experiences before their 18th birthday.":"The example country observation is unavailable.");
  text("country-story-context",storyCountry?"Survey definitions and coverage differ. View the country source and notes in the data explorer.":"");
  const f=getCountryRows(INDICATORS.femaleChildSexualViolence,null).length,m=getCountryRows(INDICATORS.maleChildSexualViolence,null).length;
  text("coverage-female",formatCount(f));text("coverage-male",formatCount(m));const max=Math.max(1,f,m);
  $("coverage-female-bar").style.width=(f/max*100)+"%";$("coverage-male-bar").style.width=(m/max*100)+"%";
  renderStoryStep(activeStoryStep);
}
function renderStoryStep(index){
  activeStoryStep=Math.max(0,Math.min(2,index));const isCoverage=activeStoryStep===2;
  document.querySelectorAll("[data-story-step]").forEach(el=>el.classList.toggle("is-active",Number(el.dataset.storyStep)===activeStoryStep));
  document.querySelectorAll(".story-progress i").forEach((el,i)=>el.classList.toggle("is-active",i===activeStoryStep));
  $("story-prev").disabled=activeStoryStep===0;$("story-next").disabled=activeStoryStep===2;
  $("story-pictogram-wrap").hidden=isCoverage;$("story-coverage").hidden=!isCoverage;
  if(isCoverage){text("story-visual-label","The data gap");text("story-visual-title","Available country / area observations");text("story-visual-source","UNICEF SDMX · latest available observations per area");return;}
  const row=activeStoryStep===0?storyGlobal:storyCountry;
  text("story-visual-label",activeStoryStep===0?"Global estimate":(row?.areaName??"Country example"));
  text("story-visual-title",activeStoryStep===0?"Before age 18 · female":"One country survey · female");
  text("story-visual-value",formatPercent(row?.value));
  text("story-visual-source",row?"UNICEF · reference year "+row.year+(row.coverageTime?" · "+row.coverageTime:""):"UNICEF Child Protection · awaiting data");
  updatePeople($("story-people-grid"),row?.value,row?.areaName??"");
}
function setupStory(){
  createPeopleGrid($("story-people-grid"),"story");createPeopleGrid($("country-people-grid"),"country");renderStoryStep(0);
  $("story-prev").addEventListener("click",()=>navigateStory(activeStoryStep-1));
  $("story-next").addEventListener("click",()=>navigateStory(activeStoryStep+1));
  if("IntersectionObserver" in window){
    const observer=new IntersectionObserver(entries=>{
      const visible=entries.filter(e=>e.isIntersecting).sort((a,b)=>Math.abs(a.boundingClientRect.top-window.innerHeight*.33)-Math.abs(b.boundingClientRect.top-window.innerHeight*.33));
      if(visible.length)renderStoryStep(Number(visible[0].target.dataset.storyStep));
    },{rootMargin:"-18% 0px -50% 0px",threshold:0});
    document.querySelectorAll("[data-story-step]").forEach(el=>observer.observe(el));
  }
}
function navigateStory(index){
  renderStoryStep(index);
  if(window.matchMedia("(min-width: 761px)").matches)document.querySelector('[data-story-step="'+activeStoryStep+'"]')?.scrollIntoView({behavior:REDUCED_MOTION?"instant":"smooth",block:"center"});
}

// ---------- Chart.js (correct labels/tooltip values; no dummy points) ----------
function chartBaseOptions(){
  return {responsive:true,maintainAspectRatio:false,animation:REDUCED_MOTION?false:{duration:450},interaction:{mode:"nearest",intersect:false},plugins:{
    legend:{labels:{color:PALETTE.muted,usePointStyle:true,boxWidth:9,font:{family:"Inter, Arial",size:11}}},
    tooltip:{backgroundColor:PALETTE.navy,padding:12,titleFont:{family:"Inter, Arial",weight:"600"},bodyFont:{family:"Inter, Arial"},displayColors:true}
  }};
}
function percentAxisOptions(){
  const max=records.filter(r=>isCountry(r)&&isTotalBreakdown(r)).reduce((v,r)=>Math.max(v,r.value),0);
  return {beginAtZero:true,max:Math.min(100,Math.max(10,Math.ceil(max/10)*10)),grid:{color:PALETTE.grid},ticks:{color:PALETTE.muted,callback:v=>v+"%",font:{size:11}}};
}
function labelsAxis(){return {grid:{display:false},ticks:{color:PALETTE.muted,autoSkip:false,font:{size:11}}};}
function clearChart(id,message){
  charts.get(id)?.destroy();charts.delete(id);
  const canvas=$(id),empty=canvas.parentElement.querySelector(".chart-empty");canvas.hidden=Boolean(message);empty.hidden=!message;empty.textContent=message??"";
}
function mountChart(id,config){
  if(typeof Chart==="undefined"){clearChart(id,"Chart.js could not load. Data are still available in the table.");return;}
  clearChart(id,null);charts.set(id,new Chart($(id),config));
}
function drawCountryRanking(rows){
  const id="girls-chart";
  if(!rows.length){clearChart(id,"No observations for this selection. Choose another survey year or indicator.");return;}
  const sorted=[...rows].sort((a,b)=>b.value-a.value).slice(0,10);
  text("rank-subtitle","Showing "+sorted.length+" of "+rows.length+" available survey observations. Hover a bar for its year.");
  const base=chartBaseOptions();
  mountChart(id,{type:"bar",data:{labels:sorted.map(r=>r.areaName),datasets:[{label:getActiveMapMetric().label,data:sorted.map(r=>r.value),backgroundColor:PALETTE.blue,borderRadius:5,maxBarThickness:20}]},options:{...base,indexAxis:"y",plugins:{...base.plugins,legend:{display:false},tooltip:{...base.plugins.tooltip,callbacks:{label:ctx=>formatPercent(sorted[ctx.dataIndex].value)+" · survey "+sorted[ctx.dataIndex].year,afterLabel:ctx=>sorted[ctx.dataIndex].source||""}}},scales:{x:percentAxisOptions(),y:labelsAxis()},onClick:(_event,items)=>{if(items.length)chooseCountry(sorted[items[0].index].areaCode,true);}}});
}
function drawSexComparison(pairs){
  const id="sex-comparison-chart";
  text("pair-subtitle",pairs.length?"Matched observations from "+pairs.length+" areas. Each pair uses the same survey year; latest mode may mix years across areas.":"No matched observations for this selection. Choose Latest available to see all available pairs.");
  if(!pairs.length){clearChart(id,"No female and male observations share this survey year.");return;}
  const base=chartBaseOptions(),area=$(id).parentElement;area.style.height=Math.max(290,pairs.length*35+65)+"px";
  mountChart(id,{type:"bar",data:{labels:pairs.map(r=>r.areaName+" ("+r.year+")"),datasets:[{label:"Female",data:pairs.map(r=>r.first),backgroundColor:PALETTE.deep,borderRadius:4,maxBarThickness:13},{label:"Male",data:pairs.map(r=>r.second),backgroundColor:PALETTE.light,borderRadius:4,maxBarThickness:13}]},options:{...base,indexAxis:"y",interaction:{mode:"index",intersect:false},plugins:{...base.plugins,tooltip:{...base.plugins.tooltip,callbacks:{label:ctx=>ctx.dataset.label+": "+formatPercent(ctx.parsed.x),afterBody:ctx=>ctx.length?"Matched survey year: "+pairs[ctx[0].dataIndex].year:""}}},scales:{x:percentAxisOptions(),y:labelsAxis()}}});
}
function drawCoverage(){
  const id="coverage-chart",points=getCoverage();
  if(!points.length){clearChart(id,"Survey coverage is unavailable.");return;}
  const base=chartBaseOptions(),datapoints=key=>points.map(p=>p[key]);
  mountChart(id,{type:"line",data:{labels:points.map(p=>String(p.year)),datasets:[{label:"Female indicator",data:datapoints("female"),borderColor:PALETTE.deep,backgroundColor:PALETTE.deep,pointRadius:3,borderWidth:2,tension:0},{label:"Male indicator",data:datapoints("male"),borderColor:PALETTE.light,backgroundColor:PALETTE.light,pointRadius:3,borderWidth:2,tension:0}]},options:{...base,interaction:{mode:"index",intersect:false},plugins:{...base.plugins,tooltip:{...base.plugins.tooltip,callbacks:{label:ctx=>ctx.dataset.label+": "+ctx.parsed.y+" reporting areas"}}},scales:{x:{grid:{display:false},ticks:{color:PALETTE.muted,maxTicksLimit:11}},y:{beginAtZero:true,grid:{color:PALETTE.grid},ticks:{color:PALETTE.muted,precision:0},title:{display:true,text:"Areas with data",color:PALETTE.muted}}}}});
}

// ---------- Leaflet choropleth and country selector ----------
function mapColor(value){
  if(!Number.isFinite(value))return "#dce2e5";
  if(value<5)return "#c6e5f4";if(value<10)return "#91c8e3";if(value<20)return "#529fc6";if(value<30)return "#2677a4";return "#174a75";
}
function getMapAreaCode(feature){
  const p=feature.properties??{},candidates=[p.ISO_A3_EH,p.ISO_A3,p.ADM0_A3].filter(c=>/^[A-Z]{3}$/.test(c??""));
  return candidates.find(code=>records.some(r=>r.areaCode===code))??candidates[0]??null;
}
function getMapAreaName(feature){const p=feature.properties??{};return p.ADMIN||p.NAME||p.name||"Unknown area";}
function featureStyle(feature,selected=false){
  const row=rowsByArea.get(getMapAreaCode(feature));return {color:selected?"#124b76":"#a4bac8",weight:selected?1.7:.7,opacity:.9,fillColor:mapColor(row?.value),fillOpacity:row ? .95 : .8};
}
function createMapTooltip(feature,row){
  const el=document.createElement("div");el.className="map-tooltip";const name=document.createElement("strong"),value=document.createElement("span"),meta=document.createElement("small");
  name.textContent=row?.areaName??getMapAreaName(feature);value.textContent=row?formatPercent(row.value):"No data";
  meta.textContent=row?"Survey "+row.year+" · "+getActiveMapMetric().label:"No observation for this selection";el.append(name,value,meta);return el;
}
function showCountryFocus(code,featureName){
  const row=rowsByArea.get(code),name=row?.areaName??featureName;
  text("inspector-country-name",name??"Choose an area");text("inspector-country-value",formatPercent(row?.value));
  text("inspector-country-meta",row?"Survey "+row.year+" · "+getActiveMapMetric().label+(row.coverageTime?" · "+row.coverageTime:""):name?"No observation for this filter. No data is not zero.":"Hover over the map or use the area selector.");
  text("inspector-country-source",row?.source?"Source: "+row.source:"");$("inspector-country-source").hidden=!row?.source;
  const note=[row?.note,row?.seriesNote].filter(Boolean).join(" ");text("inspector-note-text",note);$("inspector-footnote").hidden=!note;$("inspector-footnote").open=false;
  updatePeople($("country-people-grid"),row?.value,name??"");
}
function chooseCountry(code,fit=false){
  selectedAreaCode=code||null;hoveredAreaCode=null;
  if(code&&rowsByArea.has(code))countryFilter.value=code;else countryFilter.value="";
  for(const [key,layer] of featureLayers)layer.setStyle(featureStyle(layer.feature,key===selectedAreaCode));
  const layer=featureLayers.get(code);showCountryFocus(code,layer?getMapAreaName(layer.feature):undefined);
  if(fit&&layer&&map){map.fitBounds(layer.getBounds(),{padding:[35,35],maxZoom:4,animate:!REDUCED_MOTION});}
}
function addMapFeatureInteractions(feature,layer){
  const code=getMapAreaCode(feature),name=getMapAreaName(feature);
  if(code)featureLayers.set(code,layer);layer.bindTooltip(createMapTooltip(feature,rowsByArea.get(code)),{sticky:true,direction:"auto"});
  layer.on({
    mouseover:()=>{hoveredAreaCode=code;layer.setStyle({weight:1.5,color:"#215e89",fillOpacity:1});layer.bringToFront();showCountryFocus(code,name);},
    mouseout:()=>{hoveredAreaCode=null;layer.setStyle(featureStyle(feature,code===selectedAreaCode));const selected=featureLayers.get(selectedAreaCode);showCountryFocus(selectedAreaCode,selected?getMapAreaName(selected.feature):undefined);},
    click:()=>chooseCountry(code,false),
  });
}
function updateMapSummary(rows){
  const count=rows.length,mean=count?rows.reduce((sum,r)=>sum+r.value,0)/count:null,top=[...rows].sort((a,b)=>b.value-a.value)[0];
  text("map-country-count",formatCount(count));text("map-country-mean",formatPercent(mean));text("map-top-value",formatPercent(top?.value));text("map-top-country",top?.areaName??"Unavailable");text("map-top-year",top?.year??"—");
  text("map-data-count",count+" areas");text("map-indicator-description",getActiveMapMetric().description);
  text("map-summary-note",getSelectedYear()===null?"Latest available per area can mix survey years and methodologies. The arithmetic mean is not a global estimate.":"Selected survey year: "+getSelectedYear()+". Survey definitions may differ; the arithmetic mean is not a global estimate.");
}
function updateAreaFilter(){
  const previous=selectedAreaCode;countryFilter.replaceChildren(new Option("Select an area",""));
  [...currentRows].sort((a,b)=>a.areaName.localeCompare(b.areaName)).forEach(r=>countryFilter.add(new Option(r.areaName+" ("+r.year+")",r.areaCode)));
  countryFilter.disabled=!currentRows.length;
  if(previous&&rowsByArea.has(previous)){countryFilter.value=previous;}else{selectedAreaCode=null;countryFilter.value="";}
}
function renderMapData(){
  currentRows=getCountryRows(getActiveMapMetric().indicator,getSelectedYear());rowsByArea=new Map(currentRows.map(r=>[r.areaCode,r]));updateMapSummary(currentRows);updateAreaFilter();
  if(worldLayer){
    let mapped=0;for(const [code,layer] of featureLayers){layer.setStyle(featureStyle(layer.feature,code===selectedAreaCode));layer.setTooltipContent(createMapTooltip(layer.feature,rowsByArea.get(code)));if(rowsByArea.has(code))mapped++;}
    text("map-status",mapped+" of "+currentRows.length+" reporting areas match map boundaries. Grey areas have no observation or no boundary match at this scale.");
  }
  const layer=featureLayers.get(selectedAreaCode);showCountryFocus(selectedAreaCode,layer?getMapAreaName(layer.feature):undefined);
}
async function fetchJson(url,timeout=8000){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
  try{const response=await fetch(url,{signal:controller.signal});if(!response.ok)throw new Error("HTTP "+response.status);return await response.json();}finally{clearTimeout(timer);}
}
async function loadWorldMap(){
  if(map){renderMapData();map.invalidateSize();return;}
  if(mapLoading)return;
  if(typeof L==="undefined"){text("map-status","Leaflet could not load. Use the area selector, charts or table instead.");return;}
  mapLoading=true;
  try{
    let geoJSON;try{geoJSON=await fetchJson(LOCAL_MAP_URL);}catch{geoJSON=await fetchJson(WORLD_MAP_URL);}
    if(geoJSON?.type!=="FeatureCollection"||!Array.isArray(geoJSON.features))throw new Error("Invalid GeoJSON boundary data.");
    map=L.map($("world-map"),{center:[15,0],zoom:1.4,minZoom:.2,maxZoom:6,zoomSnap:.1,scrollWheelZoom:false,zoomControl:true,attributionControl:true});
    map.attributionControl.setPrefix("");map.attributionControl.addAttribution("Natural Earth");
    featureLayers=new Map();worldLayer=L.geoJSON(geoJSON,{style:f=>featureStyle(f),onEachFeature:addMapFeatureInteractions}).addTo(map);
    const bounds=[[-60,-180],[85,180]];map.fitBounds(bounds,{padding:[7,7],animate:false});
    map.setMaxBounds([[-85,-208],[88,208]]);renderMapData();
    if("ResizeObserver" in window)new ResizeObserver(()=>map?.invalidateSize({pan:false})).observe($("world-map"));
  }catch(err){text("map-status","Map boundaries unavailable. You can still use the area selector, charts and table.");console.warn("Map unavailable",err);}finally{mapLoading=false;}
}

// ---------- Year and timeline controls ----------
function populateYearFilter(){
  const previous=yearFilter.value||"latest",all=getCountryRows(getActiveMapMetric().indicator,null);
  // Derive available years from ALL matching country series, not just latest observations.
  timelineYears=[...new Set(records.filter(r=>r.indicator===getActiveMapMetric().indicator&&isCountry(r)&&isTotalBreakdown(r)).map(r=>r.year))].sort((a,b)=>a-b);
  yearFilter.replaceChildren(new Option("Latest available per area","latest"));
  [...timelineYears].reverse().forEach(year=>yearFilter.add(new Option(String(year),String(year))));
  yearFilter.value=timelineYears.includes(Number(previous))?previous:"latest";yearFilter.disabled=!all.length;
  timelineSlider.max=String(Math.max(0,timelineYears.length-1));timelineSlider.disabled=timelineYears.length<2;
  timelinePlay.disabled=timelineYears.length<2; text("timeline-start-year",timelineYears[0]??"—");text("timeline-end-year",timelineYears.at(-1)??"—");
}
function syncTimelineControls(){
  const year=getSelectedYear();if(!timelineYears.length){text("timeline-current-year","—");text("timeline-hint","No survey years available.");return;}
  const index=year===null?timelineYears.length-1:Math.max(0,timelineYears.indexOf(year));
  timelineSlider.value=String(index);text("timeline-current-year",year===null?"Latest":year);
  text("timeline-hint",year===null?"Latest available observations may mix survey years. Press Play to explore available years.":"Showing observations for "+year+". Only years with available observations are included.");
}
function stopTimelinePlayback(){
  if(playbackTimer!==null){clearInterval(playbackTimer);playbackTimer=null;}
  timelinePlay.setAttribute("aria-pressed","false");text("timeline-play-icon","▶");text("timeline-play-label","Play");
}
function setYear(year){yearFilter.value=String(year);renderDashboard();}
function toggleTimelinePlayback(){
  if(playbackTimer!==null){stopTimelinePlayback();return;}if(timelineYears.length<2)return;
  if(getSelectedYear()===null||Number(timelineSlider.value)>=timelineYears.length-1)setYear(timelineYears[0]);
  timelinePlay.setAttribute("aria-pressed","true");text("timeline-play-icon","Ⅱ");text("timeline-play-label","Pause");
  playbackTimer=setInterval(()=>{const next=Number(timelineSlider.value)+1;if(next>=timelineYears.length){stopTimelinePlayback();return;}setYear(timelineYears[next]);if(next===timelineYears.length-1)stopTimelinePlayback();},1500);
}
function renderTable(){
  const body=$("observation-table-body");body.replaceChildren();
  const rows=[...currentRows].sort((a,b)=>a.areaName.localeCompare(b.areaName));
  if(!rows.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=5;td.textContent="No observations for the selected filter.";tr.append(td);body.append(tr);}
  else for(const row of rows){const tr=document.createElement("tr");for(const val of [row.areaName,row.year,formatPercent(row.value),row.source||"—",row.note||"—"]){const td=document.createElement("td");td.textContent=String(val);tr.append(td);}body.append(tr);}
  $("download-csv").disabled=!rows.length;
}
function downloadCSV(){
  const csvCell=x=>{let s=String(x??"");if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
  const header=["area_code","area_name","survey_year","indicator","reported_prevalence_percent","source","coverage_time","observation_status","survey_note","series_note"];
  const lines=[header,...currentRows.map(r=>[r.areaCode,r.areaName,r.year,r.indicator,r.value,r.source,r.coverageTime,r.status,r.note,r.seriesNote])].map(arr=>arr.map(csvCell).join(","));
  const url=URL.createObjectURL(new Blob([lines.join("\r\n")],{type:"text/csv;charset=utf-8"})),a=document.createElement("a");a.href=url;a.download="unsilenced-"+getActiveMapMetric().label.toLowerCase()+"-"+yearFilter.value+".csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function renderDashboard(){
  renderMapData();drawCountryRanking(currentRows);drawSexComparison(getPairedRows(getSelectedYear()));syncTimelineControls();renderTable();
}

// ---------- Data loading / explicit local snapshot fallback ----------
function updateStatus(origin,message){
  dataOrigin=origin;apiChip.classList.toggle("is-live",origin==="live");apiChip.classList.toggle("is-error",origin==="error");
  text("api-connection-label",origin==="live"?"Live UNICEF data":origin==="snapshot"?"Saved UNICEF snapshot":origin==="error"?"Data unavailable":"Loading data");
  text("status-message",message);
}
function acceptPayload(payload,origin){
  records=parseObservations(payload);populateYearFilter();selectStoryData();renderDashboard();drawCoverage();
  const eligible=records.filter(r=>isCountry(r)&&isTotalBreakdown(r));
  const years=eligible.map(r=>r.year);const range=years.length?Math.min(...years)+"–"+Math.max(...years):"date range unavailable";
  updateStatus(origin,formatCount(eligible.length)+" country/area observations · "+range+(origin==="snapshot"?" · retrieved "+SNAPSHOT_DATE:""));
}
async function loadData(){
  if(loading)return;loading=true;refreshButton.disabled=true;stopTimelinePlayback();
  if(!records.length){
    updateStatus("none","Loading saved UNICEF data while connecting to the live API…");
    try{acceptPayload(await fetchJson(SNAPSHOT_URL,6000),"snapshot");}catch(err){console.warn("Snapshot unavailable",err);}
  }
  if(records.length&&!map)loadWorldMap();
  try{
    const payload=await fetchJson(DATA_URL,7000);acceptPayload(payload,"live");
    if(!map)await loadWorldMap();
  }catch(error){
    if(records.length)updateStatus(dataOrigin==="live"?"live":"snapshot","Live refresh unavailable. Showing "+(dataOrigin==="live"?"the last successful live data.":"saved UNICEF data retrieved "+SNAPSHOT_DATE+"."));
    else{
      updateStatus("error","No live or saved dataset is available. Serve the project through Live Server and try Refresh data.");
      for(const id of CHART_CANVAS_IDS)clearChart(id,"Data not available. Try Refresh data.");
      text("map-status","No survey data available.");selectStoryData();
    }
    console.warn("Live UNICEF refresh failed",error);
  }finally{loading=false;refreshButton.disabled=false;}
}
function configureControls(){
  yearFilter.addEventListener("change",()=>{stopTimelinePlayback();renderDashboard();});
  countryFilter.addEventListener("change",()=>chooseCountry(countryFilter.value,true));
  timelineSlider.addEventListener("input",()=>{const year=timelineYears[Number(timelineSlider.value)];if(year!==undefined){stopTimelinePlayback();setYear(year);}});
  timelinePlay.addEventListener("click",toggleTimelinePlayback);refreshButton.addEventListener("click",loadData);
  $("download-csv").addEventListener("click",downloadCSV);
  document.querySelectorAll("[data-map-indicator]").forEach(button=>{
    button.addEventListener("click",()=>{
      if(activeMapIndicator===button.dataset.mapIndicator)return;
      activeMapIndicator=button.dataset.mapIndicator;stopTimelinePlayback();
      document.querySelectorAll("[data-map-indicator]").forEach(b=>{b.classList.toggle("is-active",b===button);b.setAttribute("aria-pressed",String(b===button));});
      populateYearFilter();renderDashboard();
    });
  });
}
setupCarousel();
setupReadingProgress();
setupStory();
configureControls();
loadData();


function setupReadingProgress() {
  const bar = document.querySelector(".reading-progress span");

  if (!bar) return;

  function update() {
    const page = document.documentElement;

    const max = page.scrollHeight - page.clientHeight;

    const progress = max > 0
      ? Math.max(0, Math.min(1, window.scrollY / max))
      : 0;

    bar.style.transform = "scaleX(" + progress + ")";
  }

  window.addEventListener("scroll", update, {
    passive: true
  });

  window.addEventListener("resize", update);

  if ("ResizeObserver" in window) {
    new ResizeObserver(update).observe(document.body);
  }

  update();
}
