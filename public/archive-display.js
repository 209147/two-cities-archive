// A missing field is a display concern; editing and saved values remain unchanged.
export const hasArchiveValue=value=>String(value??"").trim().length>0;
export const showArchiveField=(value,editable)=>Boolean(editable)||hasArchiveValue(value);
