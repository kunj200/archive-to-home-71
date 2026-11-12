import { describe, it, expect } from 'vitest';
import { groupMaterials } from './materialGroups';
const mats = ['1/4 KG Box Bottom','1 KG Folding','2 KG Patti','1/2 KG Folding','General / Unallocated Patti','1 KG Box Bottom','1/4 KG Pin Folding','2 KG Box Bottom','1/2 KG Box Bottom','1/4 KG Patti','1 KG Patti','1/2 KG Patti'].map((name,i)=>({id:String(i),name}));
const names = (g: any) => g.items.map((m: any) => m.name);
describe('groupMaterials', () => {
  it('orders bottoms 2,1,1/2,1/4 KG', () => expect(names(groupMaterials(mats)[0])).toEqual(['2 KG Box Bottom','1 KG Box Bottom','1/2 KG Box Bottom','1/4 KG Box Bottom']));
  it('has one shared 1 KG folding then 1/2, 1/4', () => expect(names(groupMaterials(mats)[1])).toEqual(['1 KG Folding','1/2 KG Folding','1/4 KG Pin Folding']));
  it('orders patti 2,1,1/2,1/4 KG', () => expect(names(groupMaterials(mats)[2])).toEqual(['2 KG Patti','1 KG Patti','1/2 KG Patti','1/4 KG Patti']));
  it('puts the rest in Other', () => expect(names(groupMaterials(mats)[3])).toEqual(['General / Unallocated Patti']));
  it('search filters across groups', () => expect(groupMaterials(mats,'1/2').flatMap(names)).toEqual(['1/2 KG Box Bottom','1/2 KG Folding','1/2 KG Patti']));
});
