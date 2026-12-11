// Common structural constraints: counts include physical shared blocks once per owner.
export type CountRange = readonly [number, number?];
export type CountConstraint = { roles: readonly (string | number)[]; range: CountRange };
export function satisfiesCounts(counts: ReadonlyMap<string | number, number>, constraints: readonly CountConstraint[]) {
  return constraints.every(({roles,range:[min,max]})=>{
    const amount=roles.reduce<number>((sum,role)=>sum+(counts.get(role)??0),0);
    return amount>=min && (max===undefined || amount<=max);
  });
}
export function countRoles<T extends string | number>(roles: Iterable<T>) {
  const counts=new Map<string | number,number>();
  for(const role of roles) counts.set(role,(counts.get(role)??0)+1);
  return counts;
}
