export const money = (value: number) => new Intl.NumberFormat('en-US', {
  style:'currency', currency:'EUR', maximumFractionDigits:0,
}).format(value);
export const num = (value:number) => value.toLocaleString('en-US');
export const date = (iso:string) => new Date(iso.slice(0,10) + 'T00:00:00Z')
  .toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
