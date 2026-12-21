
// Keep the collection counter tied to the selected tier and search.
(function () {
  const tierSelect = document.getElementById('animalFilter');
  const searchInput = document.getElementById('animalSearch');
  const countLabel = document.getElementById('animalCount');
  const list = document.getElementById('animalList');
  function refreshCollection() {
    const space = window.PetlingsFarms?.current === 'space';
    const tier = space ? 'all' : tierSelect.value;
    const search = searchInput.value.trim().toLocaleLowerCase();
    const matching = data.animals.filter(a =>
      (tier === 'all' || Number(a.tier) === Number(tier)) &&
      (window.PetlingsArt.visible(a) ? a.name.toLocaleLowerCase().includes(search) : '???'.includes(search))
    ).sort((a,b) => (space ? 0 : a.tier-b.tier) || (PetlingsArt.visible(a)&&PetlingsArt.visible(b)?a.name.localeCompare(b.name):Number(PetlingsArt.visible(b))-Number(PetlingsArt.visible(a))||a.id.localeCompare(b.id)));
    countLabel.textContent = space ? '(' + data.animals.filter(a=>a.discovered).length + ' / 12 discovered)' : '(' + matching.filter(a=>a.discovered).length + ' / ' + matching.length + ' discovered)';
    let previousTier=null;
    list.innerHTML = matching.map(a => {
      const heading=!space&&a.tier!==previousTier?'<h3 class="pet-art-tier-heading">Tier '+a.tier+'</h3>':'';
      previousTier=a.tier;
      return heading+'<div class="item pet-art-collection" data-animal-id="'+esc(a.id)+'"><div class="pet-art-identity">'+PetlingsArt.pet(a.id,'card')+
      '<label class="small"><input class="check" type="checkbox" ' + (a.discovered?'checked':'') + (!PetlingsArt.visible(a)?' disabled aria-label="Undiscovered animal"':'') +
      ' onchange="toggleDiscovered(\'' + a.id + '\')"> Discovered</label></div>' +
      (isAdmin && PetlingsArt.visible(a) ? '<div class="pet-art-controls"><button type="button" class="secondary" data-art-upload="'+esc(a.id)+'">'+(a.artwork_path?'Replace artwork':'Upload artwork')+'</button><button class="danger" onclick="removeAnimal(\'' + a.id + '\')">Delete</button></div>' : '') + '</div>';
    }).join('') || '<p class="muted">No animals match your search or tier filter.</p>';

  }
  const mark=document.createElement('div');mark.className='petlings-known-entry';
  mark.innerHTML='<label for="collectionKnownName">Already discovered a pet in the game?</label><div class="inline"><input id="collectionKnownName" type="text" autocomplete="off" placeholder="Enter its exact name"><button type="button" class="secondary" id="collectionKnownMark">Mark discovered</button></div><p class="muted small">Mark an animal you know by name without revealing other species.</p>';
  list.before(mark);
  const markName=mark.querySelector('input');
  function markKnown(){if(!remoteReady||changingFarm){toast('Wait for this farm to finish loading.');return;}const q=markName.value.trim().toLocaleLowerCase();const a=data.animals.find(a=>a.name.toLocaleLowerCase()===q);if(!a){toast('No exact animal name found in this farm.');return;}if(!a.discovered)toggleDiscovered(a.id);markName.value='';toast('Marked discovered: '+a.name);}
  mark.querySelector('button').addEventListener('click',markKnown);
  markName.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();markKnown();}});
  document.addEventListener('petlings:farm-changed',()=>{markName.value='';});
  list.addEventListener('click',e=>{const b=e.target.closest('button[data-art-upload]');if(b&&isAdmin)PetlingsArt.open(b.dataset.artUpload);});
  renderAnimals = refreshCollection;
  // The inline onchange/oninput handlers already call the final renderAnimals wrapper.
  // Do not render the list again here, as that removes admin Edit tier buttons.
  refreshCollection();
})();
