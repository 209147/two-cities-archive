// Escape cancels one currently active layer. A blocked confirmation consumes
// the key too, leaving the underlying page and other open windows untouched.
export function handleArchiveEscape(event,actions){
  if(event.key!=="Escape"||event.defaultPrevented||event.isComposing||event.keyCode===229)return false;
  if(event.repeat){event.preventDefault();return true;}
  for(const cancel of actions){
    if(cancel()){
      event.preventDefault();
      event.stopPropagation?.();
      return true;
    }
  }
  return false;
}
