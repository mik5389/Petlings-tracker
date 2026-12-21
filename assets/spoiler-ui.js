// Shared spoiler preference. Presentation only; never changes shared records.
(function(){
  'use strict';
  const key='petlings-encyclopedia-spoilers-v1';
  let enabled=false;
  try{enabled=localStorage.getItem(key)==='true'}catch(_){}
  const visible=a=>enabled || a?.discovered===true;
  const controls=[];
  function setEnabled(value){
    enabled=!!value;
    try{localStorage.setItem(key,String(enabled))}catch(_){}
    controls.forEach(el=>el.checked=enabled);
    renderAll();
    document.dispatchEvent(new CustomEvent('petlings:spoilers-changed'));
  }
  window.PetlingsSpoilers={visible,setEnabled,get enabled(){return enabled}};
  function bind(checkbox){if(!checkbox)return;controls.push(checkbox);checkbox.checked=enabled;checkbox.addEventListener('change',()=>setEnabled(checkbox.checked));}
  function addToggle(sectionId,anchorId){
    const anchor=document.getElementById(anchorId);if(!anchor)return;
    const holder=document.createElement('div');holder.className='petlings-spoiler-control';
    const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.className='check';checkbox.id='petlingsSpoilers'+sectionId;
    const label=document.createElement('label');label.htmlFor=checkbox.id;label.textContent='Show spoilers (all animals and recipes)';
    holder.append(checkbox,label);
    const help=document.createElement('p');help.className='muted small';help.textContent='Off: undiscovered animals appear as ??? without artwork. Use exact-name entry to mark a pet you already know.';holder.append(help);
    anchor.before(holder);bind(checkbox);
  }
  addToggle('Animals','animalList');addToggle('Recipes','recipeList');
  addToggle('Planner','guidedAnimalFields');addToggle('Inventory','inventoryList');
  const discover=document.getElementById('discoveryReveal');bind(discover);
  if(discover?.parentElement)discover.parentElement.lastChild.textContent=' Show spoilers (all animals and recipes)';
  renderAnimals();renderRecipes();renderInventory();renderInventoryCombos();renderDiscover();
})();
