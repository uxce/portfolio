// Portfolio summaries. An owner-supplied scan can be linked with the file field.
const records=[
  {title:'CompTIA Tech+',description:'IT fundamentals, hardware, networking, software, data and security.',file:null},
  {title:'Microsoft Specialist 2019',description:'Microsoft application skills. Listed in Alex’s portfolio as Microsoft Specialist 2019.',file:null}
];
export function createCredentials(){
  const dialog=globalThis.document?.getElementById('credentials');
  const buttons=dialog?.querySelectorAll?.('.credList button');
  function open(index=0){
    if(!buttons)return;
    const record=records[index],body=dialog.querySelector('#credBody');
    buttons.forEach((el,i)=>el.setAttribute('aria-pressed',String(i===index)));
    const title=document.createElement('h3'),text=document.createElement('p');
    title.textContent=record.title;text.textContent=record.description;
    body.replaceChildren(title,text);
    if(record.file){
      const link=document.createElement('a');
      link.href=record.file;link.textContent='View certificate';link.target='_blank';link.rel='noopener';
      body.append(link);
    }
    if(!dialog.open)dialog.showModal();
    buttons[index].focus();
  }
  if(buttons){
    buttons.forEach((el,i)=>el.onclick=()=>open(i));
    dialog.querySelector('.credClose').onclick=()=>dialog.close();
    dialog.addEventListener('click',e=>{
      if(e.target!==dialog)return;
      const r=dialog.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
    });
  }
  return {open,get visible(){return dialog?.open;}};
}
