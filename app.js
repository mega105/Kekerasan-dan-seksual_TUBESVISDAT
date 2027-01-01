
/* UnSilenced — integrated dashboard using the team's cleaned dataset.
   Phase 1 hero, pictograms, Chart.js, Leaflet and timeline preserved. */
"use strict";

const DATA_URL = "data/global_child_violence.json";
const LOCAL_MAP_URL = "data/world-countries.geojson";
const WORLD_MAP_URL = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson";
const FEMALE = "PT_F_18-29_SX-V_AGE-18";
const MALE = "PT_M_18-29_SX-V_AGE-18";

const INDICATORS = {
  [FEMALE]: {topic:"sexual",title:"Sexual violence before 18 — female",description:"Percentage of women aged 18–29 who reported experiencing sexual violence before age 18 (retrospective survey).",unit:"PCNT",source:"UNICEF",cuts:[5,10,20,30]},
  [MALE]: {topic:"sexual",title:"Sexual violence before 18 — male",description:"Percentage of men aged 18–29 who reported experiencing sexual violence before age 18 (retrospective survey).",unit:"PCNT",source:"UNICEF",cuts:[5,10,20,30]},
  "PT_CHLD_1-14_PS-PSY-V_CGVR": {topic:"discipline",title:"Violent discipline",description:"Reported percentage of children aged 1–14 experiencing violent discipline by caregivers. Consult survey notes for differences in coverage.",unit:"PCNT",source:"UNICEF",cuts:[20,40,60,80]},
  "PT_ST_13-15_BUL_30-DYS": {topic:"bullying",title:"Bullying among students",description:"Reported percentage of students aged 13–15 experiencing bullying; the indicator refers to the past 30 days, with survey-specific exceptions in the notes.",unit:"PCNT",source:"UNICEF",cuts:[10,25,40,60]},
  "HBSC_143": {topic:"cyber",title:"Cyberbullying",description:"Percentage reporting cyberbullying at least once in the preceding few months, by age (11, 13 or 15) and sex.",unit:"PCNT",source:"HBSC",cuts:[5,10,20,30]},
  "HBSC_57": {topic:"fighting",title:"Physical fighting — at least once",description:"Percentage involved in at least one physical fight during the preceding 12 months, by age and sex.",unit:"PCNT",source:"HBSC",cuts:[10,25,50,75]},
  "HBSC_29": {topic:"fighting",title:"Physical fighting — at least three times",description:"Percentage involved in at least three physical fights during the preceding 12 months; this group overlaps the at-least-once indicator.",unit:"PCNT",source:"HBSC",cuts:[5,10,20,30]},
  "UNODC_HOM_15_17": {topic:"fatal",title:"Recorded victims of intentional homicide",description:"Recorded number of victims aged 15–17, by sex and reporting year. Absolute counts are not population-adjusted rates or survey percentages.",unit:"COUNT",source:"UNODC",cuts:[]}
};
const TOPIC_GROUPS = [
  ["sexual","Sexual violence","UNICEF",FEMALE],
  ["discipline","Violent discipline","UNICEF","PT_CHLD_1-14_PS-PSY-V_CGVR"],
  ["bullying","Bullying","UNICEF","PT_ST_13-15_BUL_30-DYS"],
  ["cyber","Cyberbullying","HBSC","HBSC_143"],
  ["fighting","Physical fighting","HBSC","HBSC_57"],
  ["fatal","Fatal violence","UNODC","UNODC_HOM_15_17"]
];
const SOURCES = {
  UNICEF:"https://data.unicef.org/",
  HBSC:"https://gateway.euro.who.int/en/datasets/hbsc/",
  UNODC:"https://data.unodc.org/datareport/hom-victim"
};
const AGE_LABELS = {Y1T14:"1–14 years",Y11:"11 years",Y13:"13 years",Y15:"15 years",Y13T15:"13–15 years",Y15T17:"15–17 years",Y18T29:"18–29 years (retrospective)"};
const SEX_LABELS = {_T:"All sexes",F:"Female",M:"Male"};
const WEALTH_LABELS = {Q1:"Wealth: quintile 1",Q2:"Wealth: quintile 2",Q3:"Wealth: quintile 3",Q4:"Wealth: quintile 4",Q5:"Wealth: quintile 5",B20:"Wealth group B20",M40:"Wealth group M40",R40:"Wealth group R40",B40:"Wealth group B40",R60:"Wealth group R60"};
function ageLabel(code) {
  if(AGE_LABELS[code]) return AGE_LABELS[code];
  const match=/^Y(\d+)(?:T(\d+))?$/.exec(code??"");
  if(!match) return null;
  return match[2]?match[1]+"–"+match[2]+" years":match[1]+" years";
}
const PALETTE = {blue:"#397fa9",deep:"#236b98",light:"#92bed5",grid:"#e3edf3",muted:"#45677d",navy:"#153b57"};
const MAP_COLORS = ["#c6e5f4","#91c8e3","#529fc6","#2677a4","#174a75"];
const $ = id => document.getElementById(id);
const text = (id, value) => {const el=$(id); if(el) el.textContent=String(value);};
const indicatorFilter=$("indicator-filter"), ageFilter=$("age-filter"), sexFilter=$("sex-filter"), scopeFilter=$("scope-filter"), breakdownFilter=$("breakdown-filter");
const yearFilter=$("year-filter"), countryFilter=$("country-filter"), timelineSlider=$("timeline-slider"), timelinePlay=$("timeline-play"), refreshButton=$("refresh-button");
const apiChip=document.querySelector(".api-chip");
const REDUCED_MOTION=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const charts=new Map();
const CHART_CANVAS_IDS=["girls-chart","sex-comparison-chart","coverage-chart"];
let rawRecords=[], records=[], currentRows=[], rowsByArea=new Map(), map=null, worldLayer=null, featureLayers=new Map();
let selectedAreaCode=null, hoveredAreaCode=null, timelineYears=[], playbackTimer=null, activeStoryStep=0, storyExamples=[];
let loading=false,mapLoading=false;

// ---------- Educational carousel ----------
const TOPICS = [
  {title:"Sexual violence",desc:"Safety, bodily autonomy and the right to be heard.",position:"0% 0%",source:"Kompas.id · Indonesia",article:"Allegations of sexual violence and child abuse during August demonstrations",url:"https://news.google.com/rss/articles/CBMiwAFBVV95cUxQaFVYLUVJZUIzZEQ4TXd3a0VqaUdycHpTRUo1TVRNN3FEY3RfT1l4aWVENDg2X2UtUHNvMk16VDkyYnR4a1hFeWpqRVRDM3dDNWZNNU9VbVF5ZzZ5aDZtX1BCakVjS243ZjlBamU0eVhiV3RZSnE1dTV1UW8wUE1xZFZVRmU0VFhySDhvbURob1V0QTZsZlNxbDFfUGFsNV9mazNFUS1JeS1aRWxTSnpyTkRQTkowckV0VEsxLUgyT1I?oc=5"},
  {title:"Violent discipline",desc:"Every child deserves non-violent care.",position:"50% 0%",source:"Ateneo de Manila University · Philippines",article:"Disiplinang walang palo: Challenging common Filipino parenting misbeliefs",url:"https://news.google.com/rss/articles/CBMiqwFBVV95cUxPUUJEQUVmRHJSX1ZyUzVGNFB6bnhpTFFOckUyZFpRZVBhbWdHOUJLeTB2MU0zeFVpeWVFR192X0x4UUFfMlprckNNdVF4Ulgwcmo4RDZaVFZ4TGVZdkhPQ1NFWU9VVmFzS0x6Y1RHM0QtOFE3VEFLc3FqeGo4RXNDUmVPdmRMY2FuOHVZNVpUTmdqYTViR0lxVUNJWFA0Z3FaQkNPZnZfSE9JUnc?oc=5"},
  {title:"Bullying and cyberbullying",desc:"Safety at school and in digital spaces.",position:"100% 0%",source:"NHK WORLD-JAPAN · Japan",article:"School bullying in Japan hit record high in fiscal 2025",url:"https://news.google.com/rss/articles/CBMiY0FVX3lxTE0xXzJnTjhrSHBuREtKZTY1UmdTSFplVnhqZnFpSDVsLWU0dllYZXpWQmVjX3VmVmpCdjhxSW1MVldZNUVqNnVzOERmbC1ycmViWkd3bnRNeUVNT3JNbklXRXlwYw?oc=5"},
  {title:"Physical fighting",desc:"Understanding conflict among young people.",position:"0% 100%",source:"The Globe and Mail · Canada",article:"Surge in student violence brings Canadian teachers to a breaking point",url:"https://news.google.com/rss/articles/CBMisAFBVV95cUxNSkhVQnliS1NuOE5yWFpTd1NMNXE4UjdyMzRKQ0lpeWNaUFpXZ2IyVlFFSFN2ZDZEX2FvcnBkeEdhVG92dEhuTWhBS0pNX1pic1NnYTdKVExoRkR6bEc3aHJ6Ri1BMHg4X0lySWNGczRzUWJKZ2IxSHNnWlBJSXkybF9mUUNBNndpRU1WM19Uek1CWGRTSXdIbm5pTEFmV05BQmVJQ2pldzRLbjZGdnk0MQ?oc=5"},
  {title:"Fatal violence",desc:"Every child's life matters.",position:"50% 100%",source:"UNICEF · Latin America and the Caribbean",article:"Child homicides in Latin America and the Caribbean are over three times the global average",url:"https://news.google.com/rss/articles/CBMivAFBVV95cUxNYXpEZTJtTmlIdHdMT2NOd2dSZG5FMnlSdXNXcDlMMFRYODhtZXRfcE9fUVFWYldWak95dnpPeVdIYmxIRU9GaFJBVTdKQTFqaWlKaVhEQS1PVmtSYjhfbUk1YTFyRzU2UUdnOExVd3Z5Tmw2QlJzelA4blBnaTFlVjFpenprTm9DUGNmdC1aUS1IZkZrbE10WW5UV1FVdXBIOU5CanJTT2c1cm90ZXNKOW5jSVhzX2NxWENCcQ?oc=5"}
];
let activeTopic=0;
function renderCarousel(){
  const track=$("hero-cards"), dots=$("carousel-dots");
  track.replaceChildren();
  for(const offset of [-2,-1,0,1,2]){
    const i=(activeTopic+offset+TOPICS.length)%TOPICS.length,t=TOPICS[i];
    const card=document.createElement("a");card.className="topic-card";card.dataset.offset=String(offset);
    card.href=t.url;card.target="_blank";card.rel="noopener noreferrer";
    card.setAttribute("aria-label","Read "+t.article+" from "+t.source);
    const art=document.createElement("span");art.className="topic-art";art.style.setProperty("--position",t.position);art.setAttribute("aria-hidden","true");
    const copy=document.createElement("span");copy.className="topic-copy";
    const title=document.createElement("strong");title.textContent=t.title;const desc=document.createElement("small");desc.textContent=t.desc;copy.append(title,desc);
    const source=document.createElement("span");source.className="topic-source";source.textContent="Read from "+t.source+" ↗";
    copy.append(source);card.append(art,copy);track.append(card);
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
  $("carousel-prev").addEventListener("click", () => moveTopic(-1));
  $("carousel-next").addEventListener("click", () => moveTopic(1));

  const track = $("hero-cards");
  let start = null;
  let suppressClickUntil = 0;

  track.addEventListener("pointerdown", e => {
    if (!e.isPrimary || e.button !== 0) return;
    start = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });

  window.addEventListener("pointermove", e => {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    track.classList.toggle("is-dragging",
      Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy));
  });

  function finishDrag(e, cancelled = false) {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    start = null;
    track.classList.remove("is-dragging");

    if (!cancelled && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      suppressClickUntil = Date.now() + 350;
      moveTopic(dx < 0 ? 1 : -1);
    }
  }

  window.addEventListener("pointerup", e => finishDrag(e));
  window.addEventListener("pointercancel", e => finishDrag(e, true));
  track.addEventListener("click", e => {
    if (Date.now() < suppressClickUntil && e.detail !== 0) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);

  track.addEventListener("keydown", e => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    moveTopic(e.key === "ArrowLeft" ? -1 : 1);
    track.querySelector('[data-offset="0"]')?.focus({ preventScroll: true });
  });
}

function setupReadingProgress() {
  const bar = document.querySelector(".reading-progress span");
  if (!bar) return;
  function update() {
    const page = document.documentElement;
    const max = page.scrollHeight - page.clientHeight;
    const progress = max > 0 ? Math.max(0, Math.min(1, window.scrollY / max)) : 0;
    bar.style.transform = "scaleX(" + progress + ")";
  }
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
  if ("ResizeObserver" in window) new ResizeObserver(update).observe(document.body);
  update();
}

// ---------- Cleaned data adapter / dependent filters ----------
function breakdownKey(row) {
  const vals=[row.education_level,row.wealth_quintile,row.residence,row.number_chld];
  if(vals.every(v=>v==="_T"||v==="NA"||v==null||v==="")) return "all";
  return JSON.stringify(vals);
}
function breakdownLabel(key) {
  if(key==="all") return "All backgrounds";
  const [education,wealth,residence,children]=JSON.parse(key);
  return [
    education&&education!=="_T"&&education!=="NA"?"Education: "+education:"",
    wealth&&wealth!=="_T"&&wealth!=="NA"?(WEALTH_LABELS[wealth]||"Wealth: "+wealth):"",
    residence&&residence!=="_T"&&residence!=="NA"?(residence==="R"?"Rural":residence==="U"?"Urban":"Residence: "+residence):"",
    children&&children!=="_T"&&children!=="NA"?"Number of children: "+children:""
  ].filter(Boolean).join(" · ");
}
function parseIntegrated(payload) {
  if(!Array.isArray(payload)) throw Error("Expected integrated JSON array");
  const result=[], seen=new Set();
  for(const r of payload) {
    const config=INDICATORS[r.indicator_code];
    if(!config || r.review_count===true || String(r.review_count).toLowerCase()==="true") continue;
    if(r.unit!==config.unit || typeof r.value!=="number" || !Number.isFinite(r.value) || r.value<0 || !Number.isInteger(r.year)) continue;
    if(r.unit==="PCNT"&&r.value>100 || r.unit==="COUNT"&&!Number.isInteger(r.value)) continue;
    if(!r.country_code||!r.country_name||!ageLabel(r.age_group)||!SEX_LABELS[r.sex_group]||!["country_or_territory","subnational"].includes(r.area_type)) continue;
    const breakdown=breakdownKey(r);
    const key=JSON.stringify([r.indicator_code,r.country_code,r.year,r.age_group,r.sex_group,r.area_type,breakdown]);
    if(seen.has(key)) throw Error("Duplicate observation key: "+key);
    seen.add(key);
    result.push({...r,breakdownKey:breakdown});
  }
  if(!result.length) throw Error("No valid cleaned observations");
  return result;
}
function registerSupplementalIndicators(payload) {
  const topicDetails={
    snphar:["Indonesia · SNPHAR","Kemen PPPA"],
    additional:["Additional indicators","Other sources"]
  };
  for(const row of payload) {
    const code=row.indicator_code;
    if(!code||INDICATORS[code]) continue;
    let topic="additional";
    if(code.startsWith("IDN_SNPHAR_")) topic="snphar";
    else if(code.startsWith("UNODC_HOM_")) topic="fatal";
    else if(code.startsWith("PT_ST_")) topic="bullying";
    else if(code.startsWith("HBSC_")) {
      if(["HBSC_29","HBSC_57"].includes(code)) topic="fighting";
      else if(["HBSC_143","HBSC_32","HBSC_70","HBSC_71","HBSC_72"].includes(code)) topic="cyber";
      else topic="bullying";
    }
    const source=row.organization||"Other sources";
    INDICATORS[code]={
      topic,
      title:row.indicator_name||code,
      description:"Reported indicator from "+source+". Read the source notes and survey period before comparing observations.",
      unit:row.unit,
      source,
      source_url:row.source_url,
      cuts:row.unit==="PCNT"?[10,25,50,75]:[]
    };
    if(!TOPIC_GROUPS.some(group=>group[0]===topic)) {
      const [label,groupSource]=topicDetails[topic]||[source+" indicators",source];
      TOPIC_GROUPS.push([topic,label,groupSource,code]);
    }
  }
}
const unique = xs => [...new Set(xs)];
const getMetric = () => INDICATORS[indicatorFilter.value]||INDICATORS[FEMALE];
const isCount = () => getMetric().unit==="COUNT";
const getSelectedYear = () => yearFilter.value==="latest"?null:Number(yearFilter.value);
const getScope = () => scopeFilter.value;
const byArea = (a,b) => a.country_name.localeCompare(b.country_name);
const number = v => Number.isFinite(v)?new Intl.NumberFormat("en",{maximumFractionDigits:2}).format(v):"—";
const formatPercent = v => Number.isFinite(v)?number(v)+"%":"—";
const formatCount = v => Number.isFinite(v)?new Intl.NumberFormat("en",{maximumFractionDigits:0}).format(v):"—";
const formatValue = (v,unit=getMetric().unit) => unit==="COUNT"?formatCount(v):formatPercent(v);
function setOptions(select, options, preferred, fallback) {
  const previous=preferred??select.value;
  select.replaceChildren(...options.map(([id,label])=>new Option(label,id)));
  if(options.some(x=>x[0]===previous)) select.value=previous;
  else if(options.some(x=>x[0]===fallback)) select.value=fallback;
  select.disabled=options.length<=1;
}
function baseRows() {return records.filter(r=>r.indicator_code===indicatorFilter.value);}
function scopedRows() {return baseRows().filter(r=>r.area_type===getScope());}
function filterRows({includeSex=true,includeYear=false}={}) {
  return scopedRows().filter(r=>r.age_group===ageFilter.value&&(!includeSex||r.sex_group===sexFilter.value)&&r.breakdownKey===breakdownFilter.value&&(!includeYear||getSelectedYear()===null||r.year===getSelectedYear()));
}
function updateFilterOptions(reset=false) {
  const group=baseRows();
  const scopes=unique(group.map(r=>r.area_type)).sort();
  setOptions(scopeFilter,scopes.map(v=>[v,v==="subnational"?"Subnational areas":"Countries / territories"]),reset?"country_or_territory":null,"country_or_territory");
  const scoped=scopedRows();
  const ages=unique(scoped.map(r=>r.age_group)).sort((a,b)=>Number(a.match(/\d+/)[0])-Number(b.match(/\d+/)[0]));
  setOptions(ageFilter,ages.map(v=>[v,ageLabel(v)]),reset?"Y13":null,"Y13");
  const ageRows=scoped.filter(r=>r.age_group===ageFilter.value);
  const sexes=["_T","F","M"].filter(v=>ageRows.some(r=>r.sex_group===v));
  setOptions(sexFilter,sexes.map(v=>[v,SEX_LABELS[v]]),reset?"_T":null,"_T");
  const sexRows=ageRows.filter(r=>r.sex_group===sexFilter.value);
  const breakdowns=unique(sexRows.map(r=>r.breakdownKey)).sort((a,b)=>a==="all"?-1:b==="all"?1:breakdownLabel(a).localeCompare(breakdownLabel(b)));
  setOptions(breakdownFilter,breakdowns.map(v=>[v,breakdownLabel(v)]),reset?"all":null,"all");
  populateYearFilter(reset);
  updateTopicTabs();
}
function getAreaRows(rows,year) {
  const latest=new Map();
  for(const r of rows) {
    if(year!==null&&r.year!==year) continue;
    const previous=latest.get(r.country_code);
    if(!previous||r.year>previous.year) latest.set(r.country_code,r);
  }
  return [...latest.values()];
}
function yearSpan(rows) {
  if(!rows.length) return "—";
  const min=Math.min(...rows.map(r=>r.year)),max=Math.max(...rows.map(r=>r.year));
  return min===max?String(min):min+"–"+max;
}
function setupIndicatorOptions() {
  indicatorFilter.replaceChildren();
  for(const [_,label,__,first] of TOPIC_GROUPS) {
    const group=document.createElement("optgroup");
    group.label=label;
    for(const [code,config] of Object.entries(INDICATORS)) {
      if(config.topic===INDICATORS[first].topic) group.append(new Option(config.title,code));
    }
    indicatorFilter.append(group);
  }
  indicatorFilter.value=FEMALE; indicatorFilter.disabled=false;
  const tabs=$("topic-tabs");
  tabs.replaceChildren();
  for(const [topic,label,source,code] of TOPIC_GROUPS) {
    const button=document.createElement("button");
    button.type="button";button.className="topic-tab";button.dataset.topic=topic;
    const strong=document.createElement("strong"),small=document.createElement("small");
    strong.textContent=label;small.textContent=source;button.append(strong,small);
    button.addEventListener("click",()=>{
      if(getMetric().topic===topic) return;
      indicatorFilter.value=code;onFilterChange(true);
    });
    tabs.append(button);
  }
}
function updateTopicTabs() {
  document.querySelectorAll(".topic-tab").forEach(el=>el.setAttribute("aria-pressed",String(el.dataset.topic===getMetric().topic)));
}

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
function selectStoryData() {
  const sexual=records.filter(r=>[FEMALE,MALE].includes(r.indicator_code)&&r.area_type==="country_or_territory"&&r.breakdownKey==="all");
  const georgia=sexual.find(r=>r.indicator_code===FEMALE&&r.country_code==="GEO"&&r.year===2022);
  const kenyaMale=sexual.find(r=>r.indicator_code===MALE&&r.country_code==="KEN"&&r.year===2022);
  const kenyaFemale=sexual.find(r=>r.indicator_code===FEMALE&&r.country_code==="KEN"&&r.year===2022);
  const indonesiaRows=records.filter(r=>r.country_code==="IDN"&&r.area_type==="country_or_territory");
  const indonesiaSexual=indonesiaRows.find(r=>r.indicator_code==="IDN_SNPHAR_SEX_12M"&&r.year===2024&&r.sex_group==="_T"&&r.age_group==="Y13T17");
  storyExamples=[georgia,kenyaMale];
  text("global-number",formatPercent(georgia?.value));
  text("global-description",georgia?"In Georgia's 2022 survey, this share of women aged 18–29 reported sexual violence before age 18.":"The example observation is unavailable.");
  text("global-context",georgia?georgia.source+". This is a country survey estimate, not a global estimate.":"");
  text("country-story-number",formatPercent(kenyaMale?.value));
  text("country-story-description",kenyaMale?"In Kenya's 2022 survey, this share of men aged 18–29 reported sexual violence before age 18."+(kenyaFemale?" The corresponding female observation was "+formatPercent(kenyaFemale.value)+".":""):"The example observation is unavailable.");
  text("country-story-context",kenyaMale?[kenyaMale.source,kenyaMale.note].filter(Boolean).join(" · "):"");
  const female=unique(sexual.filter(r=>r.indicator_code===FEMALE).map(r=>r.country_code)).length;
  const male=unique(sexual.filter(r=>r.indicator_code===MALE).map(r=>r.country_code)).length;
  text("coverage-female",formatCount(female));text("coverage-male",formatCount(male));
  const max=Math.max(1,female,male);
  $("coverage-female-bar").style.width=(female/max*100)+"%";$("coverage-male-bar").style.width=(male/max*100)+"%";
  const indonesiaYears=unique(indonesiaRows.map(r=>r.year)).sort((a,b)=>a-b);
  const indonesiaSeries=unique(indonesiaRows.map(r=>r.indicator_code)).length;
  text("indonesia-observation-count",formatCount(indonesiaRows.length));
  text("indonesia-survey-years",indonesiaYears.join(", ")||"—");
  text("indonesia-story-coverage",indonesiaRows.length
    ?indonesiaRows.length+" observations across "+indonesiaSeries+" indicator series. These are survey records, not people."
    :"No Indonesian survey observations are available in this dataset.");
  text("indonesia-visual-value",formatPercent(indonesiaSexual?.value));
  text("indonesia-visual-title",indonesiaSexual?indonesiaSexual.source:"Indonesia survey estimate unavailable");
  text("indonesia-visual-description",indonesiaSexual
    ?"Reported sexual violence in the previous 12 months among respondents aged 13–17; all sexes."
    :"The selected Indonesian SNPHAR observation is unavailable.");
  text("indonesia-visual-note","A survey estimate for this age group and period, not an incident count or a rate for every child in Indonesia.");
  const indonesiaSource=$("indonesia-visual-source");
  if(indonesiaSexual?.source_url){indonesiaSource.href=indonesiaSexual.source_url;indonesiaSource.textContent="Kemen PPPA · SNPHAR 2024 ↗";}
  $("indonesia-explore-button").disabled=!indonesiaSexual;
  renderStoryStep(activeStoryStep);
}
function renderStoryStep(index) {
  activeStoryStep=Math.max(0,Math.min(3,index));
  const coverage=activeStoryStep===2;
  const indonesia=activeStoryStep===3;
  document.querySelectorAll("[data-story-step]").forEach(el=>el.classList.toggle("is-active",Number(el.dataset.storyStep)===activeStoryStep));
  document.querySelectorAll(".story-progress i").forEach((el,i)=>el.classList.toggle("is-active",i===activeStoryStep));
  $("story-prev").disabled=activeStoryStep===0;$("story-next").disabled=indonesia;
  $("story-pictogram-wrap").hidden=coverage||indonesia;$("story-coverage").hidden=!coverage;$("story-indonesia").hidden=!indonesia;
  if(coverage) {
    text("story-visual-label","The data gap");text("story-visual-title","Areas with available observations");text("story-visual-source","UNICEF · integrated cleaned dataset");return;
  }
  if(indonesia) {
    text("story-visual-label","Indonesia · SNPHAR 2024");text("story-visual-title","A specific survey observation");text("story-visual-source","Kemen PPPA · National Survey on Child Violence Experiences (SNPHAR)");return;
  }
  const r=storyExamples[activeStoryStep];
  text("story-visual-label",r?r.country_name+" · "+r.year:activeStoryStep===0?"Georgia · 2022":"Kenya · 2022");
  text("story-visual-title","Before age 18 · "+(activeStoryStep===0?"female":"male"));
  text("story-visual-value",formatPercent(r?.value));
  text("story-visual-source",r?"UNICEF · "+r.source:"UNICEF · awaiting cleaned data");
  updatePeople($("story-people-grid"),r?.value,r?.country_name??"");
}
function setupStory(){
  createPeopleGrid($("story-people-grid"),"story");createPeopleGrid($("country-people-grid"),"country");renderStoryStep(0);
  $("story-prev").addEventListener("click",()=>navigateStory(activeStoryStep-1));
  $("story-next").addEventListener("click",()=>navigateStory(activeStoryStep+1));
  $("indonesia-explore-button").addEventListener("click",()=>{
    if(!INDICATORS.IDN_SNPHAR_SEX_12M)return;
    indicatorFilter.value="IDN_SNPHAR_SEX_12M";onFilterChange(true);
    if([...yearFilter.options].some(option=>option.value==="2024"))yearFilter.value="2024";
    renderDashboard();chooseCountry("IDN",true);
    $("explore").scrollIntoView({behavior:REDUCED_MOTION?"instant":"smooth"});
  });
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

function chartBaseOptions(){
  return {responsive:true,maintainAspectRatio:false,animation:REDUCED_MOTION?false:{duration:450},interaction:{mode:"nearest",intersect:false},plugins:{
    legend:{labels:{color:PALETTE.muted,usePointStyle:true,boxWidth:9,font:{family:"Inter, Arial",size:11}}},
    tooltip:{backgroundColor:PALETTE.navy,padding:12,titleFont:{family:"Inter, Arial",weight:"600"},bodyFont:{family:"Inter, Arial"},displayColors:true}
  }};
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
// ---------- Chart.js: units, matching strata and coverage ----------
function valueAxis() {
  return {beginAtZero:true,...(isCount()?{}:{max:100}),grid:{color:PALETTE.grid},ticks:{color:PALETTE.muted,callback:v=>isCount()?formatCount(Number(v)):v+"%",...(isCount()?{precision:0}:{})}};
}
function drawCountryRanking() {
  const id="girls-chart",base=chartBaseOptions();
  clearChart(id,null);
  if(isCount()) {
    const series=filterRows().filter(r=>r.country_code===selectedAreaCode).sort((a,b)=>a.year-b.year);
    const area=series[0]?.country_name;
    text("map-ranking-title",area?"Recorded victims · "+area:"Recorded victims by year");
    text("rank-subtitle","Absolute recorded counts for the selected area, age and sex. No population-adjusted rate is provided.");
    if(!series.length){clearChart(id,"Choose an area to view its available annual counts.");return;}
    mountChart(id,{type:"bar",data:{labels:series.map(r=>String(r.year)),datasets:[{label:"Recorded victims",data:series.map(r=>r.value),backgroundColor:series.map(r=>r.year===getSelectedYear()?PALETTE.navy:PALETTE.blue),borderRadius:5}]},options:{...base,plugins:{...base.plugins,legend:{display:false},tooltip:{...base.plugins.tooltip,callbacks:{label:c=>formatCount(c.parsed.y)+" recorded victims"}}},scales:{x:{grid:{display:false}},y:valueAxis()}}});
    return;
  }
  text("map-ranking-title","Observed percentages by area");
  const sorted=[...currentRows].sort((a,b)=>b.value-a.value).slice(0,10);
  text("rank-subtitle","Showing "+sorted.length+" of "+currentRows.length+" area observations by reported value. Not a safety ranking; latest mode can mix years.");
  if(!sorted.length){clearChart(id,"No observations for this selection.");return;}
  mountChart(id,{type:"bar",data:{labels:sorted.map(r=>r.country_name),datasets:[{label:getMetric().title,data:sorted.map(r=>r.value),backgroundColor:PALETTE.blue,borderRadius:5,maxBarThickness:20}]},options:{...base,indexAxis:"y",plugins:{...base.plugins,legend:{display:false},tooltip:{...base.plugins.tooltip,callbacks:{label:c=>formatPercent(c.parsed.x)+" · "+sorted[c.dataIndex].year,afterLabel:c=>sorted[c.dataIndex].source||""}}},scales:{x:valueAxis(),y:labelsAxis()},onClick:(_,items)=>{if(items.length)chooseCountry(sorted[items[0].index].country_code,true);}}});
}
function pairedRows() {
  const config=getMetric(), code=indicatorFilter.value;
  const combined=records.filter(r=>(config.topic==="sexual"?[FEMALE,MALE].includes(r.indicator_code):r.indicator_code===code)&&r.area_type===getScope()&&r.age_group===ageFilter.value&&r.breakdownKey===breakdownFilter.value&&["F","M"].includes(r.sex_group)&&(getSelectedYear()===null||r.year===getSelectedYear())&&(!isCount()||r.country_code===selectedAreaCode));
  const groups=new Map();
  for(const r of combined) {
    const key=JSON.stringify([r.country_code,r.year]);const g=groups.get(key)||{};g[r.sex_group]=r;groups.set(key,g);
  }
  let pairs=[...groups.values()].filter(g=>g.F&&g.M&&g.F.unit===g.M.unit);
  if(!isCount()) {
    const latest=new Map();
    for(const p of pairs) if(!latest.has(p.F.country_code)||latest.get(p.F.country_code).F.year<p.F.year) latest.set(p.F.country_code,p);
    pairs=[...latest.values()].sort((a,b)=>byArea(a.F,b.F));
  } else pairs.sort((a,b)=>a.F.year-b.F.year);
  return pairs;
}
function drawSexComparison() {
  const id="sex-comparison-chart",base=chartBaseOptions(),all=pairedRows(),pairs=all.slice(0,10);
  text("pair-title",isCount()?"Female and male counts · selected area":"Female and male observations");
  text("pair-subtitle",pairs.length?"Showing "+pairs.length+" of "+all.length+" available matched area/year pairs. Same age, unit and population breakdown; source definitions can vary.":"No female and male observations match the selected area, year and population breakdown.");
  $(id).parentElement.style.height=Math.max(290,pairs.length*35+65)+"px";
  if(!pairs.length){clearChart(id,"No matched female and male observations. Try another year or breakdown.");return;}
  mountChart(id,{type:"bar",data:{labels:pairs.map(p=>isCount()?String(p.F.year):p.F.country_name+" ("+p.F.year+")"),datasets:[{label:"Female",data:pairs.map(p=>p.F.value),backgroundColor:PALETTE.deep,borderRadius:4,maxBarThickness:13},{label:"Male",data:pairs.map(p=>p.M.value),backgroundColor:PALETTE.light,borderRadius:4,maxBarThickness:13}]},options:{...base,indexAxis:"y",interaction:{mode:"index",intersect:false},plugins:{...base.plugins,tooltip:{...base.plugins.tooltip,callbacks:{label:c=>c.dataset.label+": "+formatValue(c.parsed.x)}}},scales:{x:valueAxis(),y:labelsAxis()}}});
}
function drawCoverage() {
  const id="coverage-chart",rows=filterRows(),base=chartBaseOptions();
  text("coverage-subtitle","Areas with data by year for the selected indicator, age, sex, geographic level and breakdown (all available years). Not a trend in violence.");
  if(!rows.length){clearChart(id,"Data coverage is unavailable.");return;}
  const start=Math.min(...rows.map(r=>r.year)),end=Math.max(...rows.map(r=>r.year));
  const years=Array.from({length:end-start+1},(_,i)=>start+i);
  mountChart(id,{type:"line",data:{labels:years.map(String),datasets:[{label:"Areas with observations",data:years.map(y=>unique(rows.filter(r=>r.year===y).map(r=>r.country_code)).length),borderColor:PALETTE.deep,backgroundColor:PALETTE.light,pointRadius:3,borderWidth:2,tension:0}]},options:{...base,plugins:{...base.plugins,tooltip:{...base.plugins.tooltip,callbacks:{label:c=>formatCount(c.parsed.y)+" reporting areas"}}},scales:{x:{grid:{display:false},ticks:{maxTicksLimit:10}},y:{beginAtZero:true,grid:{color:PALETTE.grid},ticks:{precision:0}}}}});
}
async function fetchJson(url,timeout=8000){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
  try{const response=await fetch(url,{signal:controller.signal});if(!response.ok)throw new Error("HTTP "+response.status);return await response.json();}finally{clearTimeout(timer);}
}
// ---------- Map: percentage indicators and country/territory rows only ----------
function mapEnabled(){return !isCount()&&getScope()==="country_or_territory";}
function mapColor(v) {
  if(!Number.isFinite(v))return "#dce2e5";
  const i=getMetric().cuts.findIndex(c=>v<c);
  return MAP_COLORS[i<0?4:i];
}
function renderLegend() {
  const legend=$("map-legend");legend.replaceChildren();
  const cuts=getMetric().cuts;
  const labels=cuts.map((c,i)=>(i?cuts[i-1]:0)+"–<"+c+"%").concat("≥"+cuts.at(-1)+"%","No data");
  labels.forEach((label,i)=>{const span=document.createElement("span"),swatch=document.createElement("i");swatch.style.setProperty("--swatch",i===5?"#dce2e5":MAP_COLORS[i]);span.append(swatch,document.createTextNode(label));legend.append(span);});
}
function getMapAreaCode(feature) {
  const p=feature.properties??{},candidates=[p.ISO_A3_EH,p.ISO_A3,p.ADM0_A3].filter(c=>/^[A-Z]{3}$/.test(c??""));
  return candidates.find(code=>records.some(r=>r.country_code===code&&r.area_type==="country_or_territory"))??candidates[0]??null;
}
function getMapAreaName(feature){const p=feature.properties??{};return p.ADMIN||p.NAME||p.name||"Unknown area";}
function featureStyle(feature,selected=false) {
  const r=rowsByArea.get(getMapAreaCode(feature));
  return {color:selected?"#124b76":"#a4bac8",weight:selected?1.7:.7,opacity:.9,fillColor:mapColor(r?.value),fillOpacity:r ? .95 : .8};
}
function createMapTooltip(feature,row) {
  const el=document.createElement("div");el.className="map-tooltip";
  const name=document.createElement("strong"),value=document.createElement("span"),meta=document.createElement("small");
  name.textContent=row?.country_name??getMapAreaName(feature);value.textContent=row?formatPercent(row.value):"No data";
  meta.textContent=row?row.year+" · "+SEX_LABELS[row.sex_group]+" · "+ageLabel(row.age_group):"No observation for this selection";
  el.append(name,value,meta);return el;
}
function showCountryFocus(code,featureName) {
  const r=rowsByArea.get(code),name=r?.country_name??featureName;
  text("inspector-country-name",name??"Choose an area");
  text("inspector-country-value",formatValue(r?.value));
  text("inspector-country-meta",r?r.year+" · "+SEX_LABELS[r.sex_group]+" · "+ageLabel(r.age_group)+" · "+(r.unit==="COUNT"?"Recorded victims":"Percent"):name?"No observation for this filter. Missing data is not zero.":"Use the area selector or map.");
  text("inspector-country-source",r?.source?"Source: "+r.source:"");$("inspector-country-source").hidden=!r?.source;
  text("inspector-note-text",[r?.note,r?.status?"Observation status: "+r.status:""].filter(Boolean).join(" · "));
  $("inspector-footnote").hidden=!(r?.note||r?.status);$("inspector-footnote").open=false;
  $("country-people-grid").toggleAttribute("hidden",isCount());
  text("inspector-unit-note",isCount()?"Absolute number of recorded victims, not a percentage or rate.":"Each figure represents one percentage point, not a person count.");
  if(!isCount()) updatePeople($("country-people-grid"),r?.value,name??"");
}
function chooseCountry(code,fit=false) {
  selectedAreaCode=code||null;hoveredAreaCode=null;countryFilter.value=rowsByArea.has(code)?code:"";
  const layer=featureLayers.get(code);
  if(mapEnabled()) for(const [key,l] of featureLayers)l.setStyle(featureStyle(l.feature,key===selectedAreaCode));
  showCountryFocus(code,layer?getMapAreaName(layer.feature):undefined);updateSelectedMetric();
  if(fit&&layer&&map&&mapEnabled())map.fitBounds(layer.getBounds(),{padding:[35,35],maxZoom:4,animate:!REDUCED_MOTION});
  if(isCount()){drawCountryRanking();drawSexComparison();}
}
function addMapFeatureInteractions(feature,layer) {
  const code=getMapAreaCode(feature),name=getMapAreaName(feature);
  if(code)featureLayers.set(code,layer);
  layer.bindTooltip(createMapTooltip(feature,rowsByArea.get(code)),{sticky:true,direction:"auto"});
  layer.on({
    mouseover:()=>{if(!mapEnabled())return;hoveredAreaCode=code;layer.setStyle({weight:1.5,color:"#215e89",fillOpacity:1});layer.bringToFront();showCountryFocus(code,name);},
    mouseout:()=>{if(!mapEnabled())return;hoveredAreaCode=null;layer.setStyle(featureStyle(feature,code===selectedAreaCode));const s=featureLayers.get(selectedAreaCode);showCountryFocus(selectedAreaCode,s?getMapAreaName(s.feature):undefined);},
    click:()=>{if(mapEnabled())chooseCountry(code,false);}
  });
}
async function loadWorldMap() {
  if(!mapEnabled())return;
  if(map){map.invalidateSize({pan:false});updateMapLayers();return;}
  if(mapLoading)return;
  if(typeof L==="undefined"){text("map-status","Leaflet unavailable. Use the area selector and charts.");return;}
  mapLoading=true;
  try {
    let geoJSON;try{geoJSON=await fetchJson(LOCAL_MAP_URL);}catch{geoJSON=await fetchJson(WORLD_MAP_URL);}
    if(geoJSON?.type!=="FeatureCollection"||!Array.isArray(geoJSON.features))throw Error("Invalid GeoJSON");
    if(!mapEnabled())return;
    map=L.map($("world-map"),{center:[15,0],zoom:1.4,minZoom:.2,maxZoom:6,zoomSnap:.1,scrollWheelZoom:false,zoomControl:true,attributionControl:true});
    map.attributionControl.setPrefix("");map.attributionControl.addAttribution("Natural Earth");
    featureLayers=new Map();worldLayer=L.geoJSON(geoJSON,{style:f=>featureStyle(f),onEachFeature:addMapFeatureInteractions}).addTo(map);
    map.fitBounds([[-60,-180],[85,180]],{padding:[7,7],animate:false});map.setMaxBounds([[-85,-208],[88,208]]);
    updateMapLayers();
    if("ResizeObserver" in window)new ResizeObserver(()=>{if(mapEnabled())map?.invalidateSize({pan:false});}).observe($("world-map"));
  } catch(e){text("map-status","Map boundaries unavailable. Use the selector, charts and table instead.");console.warn(e);}
  finally{mapLoading=false;}
}
function updateMapLayers() {
  if(!worldLayer||!mapEnabled())return;
  let mapped=0;
  for(const [code,layer] of featureLayers){layer.setStyle(featureStyle(layer.feature,code===selectedAreaCode));layer.setTooltipContent(createMapTooltip(layer.feature,rowsByArea.get(code)));if(rowsByArea.has(code))mapped++;}
  text("map-status",mapped+" of "+currentRows.length+" reporting areas match map boundaries. Grey indicates missing data or no boundary match; not zero.");
}
function updateMapMode() {
  const enabled=mapEnabled();
  $("map-visual").hidden=!enabled;$("map-placeholder").hidden=enabled;
  text("map-title",enabled?"Observed percentages by area":isCount()?"Recorded victim counts":"Subnational observations");
  text("map-subtitle",enabled?"Select an area on the map or use the area selector.":"Use the area selector and charts below.");
  if(enabled){renderLegend();loadWorldMap();}
  else {
    text("map-placeholder-title",isCount()?"Counts are not rates":"Subnational areas are distinct");
    text("map-placeholder-message",isCount()?"Homicide observations are absolute counts, so a choropleth of raw counts could mislead. Select an area to view its annual recorded counts.":"A country-level map cannot faithfully represent these survey areas. Use the area selector, charts and table; they are not rolled up to national totals.");
  }
}
function updateSelectedMetric() {
  if(!isCount())return;
  const r=rowsByArea.get(selectedAreaCode);
  text("map-country-mean",formatCount(r?.value));
  text("metric-two-note",r?r.country_name+" · "+r.year+" · "+SEX_LABELS[r.sex_group]:"Select an area to view its count");
}
function updateMapSummary() {
  const config=getMetric(),count=currentRows.length;
  text("indicator-title",config.title);text("map-indicator-description",config.description);
  text("indicator-unit",isCount()?"Count":"Percent (%)");
  const sourceRow=currentRows.find(r=>r.source_url)||records.find(r=>r.indicator_code===indicatorFilter.value&&r.source_url);
  const sourceName=sourceRow?.organization||config.source;
  const link=$("indicator-source-link");link.href=sourceRow?.source_url||SOURCES[sourceName]||"#methodology";link.textContent=(sourceName||"Source")+" ↗";
  text("map-country-count",formatCount(count));
  text("map-year-range",yearSpan(currentRows));text("map-data-count",count+" areas");
  text("metric-two-label",isCount()?"Recorded victims in selected area":"Mean of area values");
  if(isCount())updateSelectedMetric();
  else {
    text("map-country-mean",count?formatPercent(currentRows.reduce((sum,r)=>sum+r.value,0)/count):"—");
    text("metric-two-note","Unweighted; not a global estimate");
  }
  text("map-summary-note",(getSelectedYear()===null?"Latest available per area may mix different observation years. ":"Showing observation year "+getSelectedYear()+". ")+(isCount()?"Counts are not comparable as population-adjusted rates.":"Survey definitions and coverage can vary.")+" No data is not zero.");
}
function updateAreaFilter() {
  const previous=selectedAreaCode;
  countryFilter.replaceChildren(new Option("Select an area",""));
  [...currentRows].sort(byArea).forEach(r=>countryFilter.add(new Option(r.country_name+" ("+r.year+")",r.country_code)));
  countryFilter.disabled=!currentRows.length;
  selectedAreaCode=previous&&rowsByArea.has(previous)?previous:(isCount()&&currentRows.length?[...currentRows].sort(byArea)[0].country_code:null);
  countryFilter.value=selectedAreaCode??"";
}
function renderDashboard() {
  currentRows=getAreaRows(filterRows(),getSelectedYear());
  rowsByArea=new Map(currentRows.map(r=>[r.country_code,r]));
  updateAreaFilter();updateMapSummary();updateMapMode();updateMapLayers();
  showCountryFocus(selectedAreaCode);
  drawCountryRanking();drawSexComparison();drawCoverage();syncTimelineControls();renderTable();
}

// ---------- Timeline, table and export ----------
function populateYearFilter(reset=false) {
  const old=reset?"latest":yearFilter.value;
  timelineYears=unique(filterRows().map(r=>r.year)).sort((a,b)=>a-b);
  yearFilter.replaceChildren(new Option("Latest available per area","latest"),...([...timelineYears].reverse().map(y=>new Option(String(y),String(y)))));
  yearFilter.value=timelineYears.includes(Number(old))?old:"latest";yearFilter.disabled=!timelineYears.length;
  timelineSlider.max=String(Math.max(0,timelineYears.length-1));timelineSlider.disabled=timelineYears.length<2;
  timelinePlay.disabled=timelineYears.length<2;
  text("timeline-start-year",timelineYears[0]??"—");text("timeline-end-year",timelineYears.at(-1)??"—");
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
function renderTable() {
  const body=$("observation-table-body");body.replaceChildren();
  const rows=[...currentRows].sort(byArea);
  if(!rows.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=7;td.textContent="No observations for this selection.";tr.append(td);body.append(tr);}
  else for(const r of rows) {
    const tr=document.createElement("tr");
    for(const val of [r.country_name,r.year,formatValue(r.value,r.unit),ageLabel(r.age_group),SEX_LABELS[r.sex_group]]){const td=document.createElement("td");td.textContent=String(val);tr.append(td);}
    const sourceCell=document.createElement("td"),sourceLabel=r.source||r.organization||"—";
    if(/^https:\/\//i.test(r.source_url||"")) {
      const link=document.createElement("a");link.href=r.source_url;link.textContent=sourceLabel;link.target="_blank";link.rel="noopener noreferrer";sourceCell.append(link);
    } else sourceCell.textContent=sourceLabel;
    const noteCell=document.createElement("td");noteCell.textContent=r.note||"—";tr.append(sourceCell,noteCell);
    body.append(tr);
  }
  $("download-csv").disabled=!rows.length;
}
function downloadCSV() {
  if(!currentRows.length)return;
  const columns=Object.keys(rawRecords[0]??{}),quote=x=>{let s=String(x??"");if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
  const lines=[columns,...currentRows.map(r=>columns.map(c=>r[c]))].map(row=>row.map(quote).join(","));
  const url=URL.createObjectURL(new Blob(["\uFEFF",lines.join("\r\n")],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download="unsilenced-"+indicatorFilter.value+"-"+yearFilter.value+".csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function onFilterChange(reset=false) {
  stopTimelinePlayback();selectedAreaCode=null;updateFilterOptions(reset);renderDashboard();
}
function configureControls() {
  indicatorFilter.addEventListener("change",()=>onFilterChange(true));
  [scopeFilter,ageFilter,sexFilter,breakdownFilter].forEach(el=>el.addEventListener("change",()=>onFilterChange(false)));
  yearFilter.addEventListener("change",()=>{stopTimelinePlayback();renderDashboard();});
  countryFilter.addEventListener("change",()=>chooseCountry(countryFilter.value,true));
  timelineSlider.addEventListener("input",()=>{const year=timelineYears[Number(timelineSlider.value)];if(year!==undefined){stopTimelinePlayback();setYear(year);}});
  timelinePlay.addEventListener("click",toggleTimelinePlayback);refreshButton.addEventListener("click",loadData);
  $("download-csv").addEventListener("click",downloadCSV);
}
async function loadData() {
  if(loading)return;
  loading=true;refreshButton.disabled=true;stopTimelinePlayback();
  text("api-connection-label","Loading integrated data");
  try {
    const raw=await fetchJson(DATA_URL,12000);registerSupplementalIndicators(raw);
    const cleaned=parseIntegrated(raw);
    rawRecords=raw;records=cleaned;
    text("dataset-indicator-count",unique(raw.map(r=>r.indicator_code)).length);
    text("dataset-source-count",unique(raw.map(r=>r.organization)).length);
    text("dataset-row-count",formatCount(raw.length));
    setupIndicatorOptions();updateFilterOptions(true);selectStoryData();renderDashboard();
    apiChip.classList.add("is-live");apiChip.classList.remove("is-error");
    text("api-connection-label","Cleaned dataset · local");
    text("status-message",formatCount(records.length)+" valid observations · "+formatCount(raw.length-records.length)+" excluded from charts for review/validation");
  } catch(e) {
    apiChip.classList.remove("is-live");apiChip.classList.add("is-error");
    text("api-connection-label","Dataset unavailable");text("status-message","Check data/global_child_violence.json and reload using Live Server.");
    console.warn(e);
    if(!records.length)for(const id of CHART_CANVAS_IDS)clearChart(id,"Data unavailable.");
  } finally {loading=false;refreshButton.disabled=false;}
}

setupCarousel();setupReadingProgress();setupStory();configureControls();loadData();
