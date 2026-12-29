// Shared by the editor, directories, map, and Worker. A middle dot can be part of a location.
export function characterAffiliations(value){
  return [...new Set(String(value??"").split(/[|｜、\r\n]+/u).map(s=>s.trim()).filter(Boolean))];
}
export function characterFieldGroups(person,field){
  const values=field==="city"||field==="faction"?characterAffiliations(person[field]):[String(person[field]??"").trim()];
  return values.length?values:[""];
}
export function characterMemberships(person){
  return [...new Set([String(person.family??"").trim(),...characterAffiliations(person.faction)].filter(Boolean))];
}
