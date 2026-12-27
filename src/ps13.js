import { coupeURL } from './models.js';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';

const oldSize=6906920; // V2 still has the mismatched tire and rim geometry.

export async function loadPS13(){
  const loader=new GLTFLoader();
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),90000);
  try {
    const response=await fetch(coupeURL,{signal:controller.signal});
    if(!response.ok || Number(response.headers.get('content-length'))===oldSize){
      controller.abort();
      throw new Error(response.ok?'R2 still serves the V2 wheels':'HTTP '+response.status);
    }
    const data=await response.arrayBuffer();
    if(data.byteLength===oldSize)throw new Error('R2 still serves the V2 wheels');
    return (await loader.parseAsync(data,new URL('.',coupeURL).href)).scene;
  }finally{
    clearTimeout(timer);
  }
}
