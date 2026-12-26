// Wrap around the ends without changing the stored photo order.
export function wrapPhotoIndex(index,step,count){
  return count>0?((index+step)%count+count)%count:0;
}

// A short cooldown prevents one trackpad/wheel gesture from racing through photos.
export function createWheelPager(onStep,interval=220){
  let last=-Infinity;
  return {
    reset(){last=-Infinity;},
    handle(event){
      if(event.ctrlKey||event.metaKey)return;
      const delta=Math.abs(event.deltaY)>=Math.abs(event.deltaX)?event.deltaY:event.deltaX;
      if(!delta)return;
      event.preventDefault();
      if(event.timeStamp-last<interval)return;
      last=event.timeStamp;
      onStep(delta>0?1:-1);
    }
  };
}
