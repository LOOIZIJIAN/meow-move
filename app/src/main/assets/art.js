(function(global){
'use strict';
// One line icon set across the workout log. Size comes from the surrounding control.
const MUSCLE={'胸':'chest','背':'back','腿':'leg','臀':'leg','小腿':'leg','肩':'shoulder','二头':'arm','三头':'arm','核心':'core'};
const EQUIPMENT={'杠铃':'barbell','哑铃':'dumbbell','器械':'stack','绳索':'cable','自重':'mat','壶铃':'kettlebell'};
const GROUP={chest:'barbell',back:'latbar',leg:'sneaker',shoulder:'dumbbell',arm:'arm',core:'mat'};
const icons={arm:'biceps-flexed',barbell:'dumbbell',dumbbell:'dumbbell',stack:'layers',latbar:'arrow-down-to-line',sneaker:'footprints',kettlebell:'weight',mat:'person-standing',cable:'cable',clipboard:'clipboard-list',books:'library',stopwatch:'timer',notebook:'notebook-text',calendar:'calendar-days',trophy:'trophy',chart:'chart-no-axes-combined',flag:'flag',plus:'plus',repeat:'repeat'};
const color=muscle=>MUSCLE[muscle]||'core';
const tint=muscle=>'t-'+color(muscle);
const S=(name,size=22)=>`<i class="sl-icon" data-lucide="${icons[name]||'dumbbell'}" style="width:${Math.min(size,22)}px;height:${Math.min(size,22)}px" aria-hidden="true"></i>`;
const exercise=(state,e)=>e?(EQUIPMENT[global.MeowTraining?.equipment(state,e)]||GROUP[color(e.muscle)]):'dumbbell';
const group=muscles=>GROUP[color(muscles?.[0])]||'dumbbell';
const appearance=state=>['dark','light','system'].includes(state.preferences.appearance)?state.preferences.appearance:'dark';
const scheme=(state,systemDark)=>appearance(state)==='system'?(systemDark?'dark':'light'):appearance(state);
const mark=()=>`<svg class="sl-mark" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true" fill="currentColor"><path d="M1 24 7 8h5L6 24zM9 28 18 4h5l-9 24zM20 24l6-16h5l-6 16z"/></svg>`;
const art={S,tint,color,exercise,group,GROUP,appearance,scheme,mark};
if(typeof module!=='undefined'&&module.exports)module.exports=art;else global.MeowArt=art;
})(typeof window!=='undefined'?window:globalThis);
