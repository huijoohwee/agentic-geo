export type Stop = {id:string,name:string,coords:readonly [number,number]}
export type Pattern = {id:string,mode:string,stops:string[]}
export type Call = {id:string,arrival:number,departure:number,board:boolean,exit:boolean}
export type Trip = {id:string,route:string,calls:Call[]}
export type Network = {stops:Stop[],routes:Pattern[]} & ({kind:'model'}|{kind:'schedule',runs:Trip[]})
export type Journey = {id:string,stop:string,seconds:number,walkMeters:number,legs:{route:string,from:string,to:string}[]}
export const transitAssumptions: Readonly<Record<string,number>>
export function indexTransit(network:Network):{
  edges:{from:string,to:string,route:string}[]
  nearby(coords:Stop['coords']):{id:string,meters:number}[]
  reach(options:{origin:string,minutes:number,departure?:number},places?:Pick<Stop,'id'|'coords'>[]):{
    origin:string,minutes:number,departure:number,catchments:{id:string,seconds:number,radius:number}[],results:Journey[]
  }
}
