// Media keys are immutable IDs; the bucket is private and served via the archive's existing API.
export const sceneKey=id=>"scenes/"+id;
export const musicKey=id=>"music/"+id;

// Database changes are committed first. Storage cleanup must not turn a successful edit into a failed save.
export async function removeMediaObjects(env,keys){
  if(!env.MEDIA||!keys.length)return;
  try{
    for(let i=0;i<keys.length;i+=1000)await env.MEDIA.delete(keys.slice(i,i+1000));
  }catch(error){
    console.error("R2 media cleanup failed",error);
  }
}
