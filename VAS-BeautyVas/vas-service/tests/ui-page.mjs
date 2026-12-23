import {readFileSync} from 'node:fs'
import {createTestRoot} from './dom-fixture.mjs'
let serial=0
export async function makePage(url){
  let root
  const bundle=readFileSync(new URL('../public/app.js',import.meta.url),'utf8').replaceAll("from '/","from '"+new URL('../public/',import.meta.url).href)
  async function navigate(href){
    const target=new URL(href,root?location.href:url)
    root=createTestRoot(target.href)
    await import('data:text/javascript;base64,'+Buffer.from(bundle).toString('base64')+'#page'+(++serial))
    return root
  }
  await navigate(url)
  return {get root(){return root},navigate}
}
