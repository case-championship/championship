// Minimal DOM for unit tests in Node, without a network or browser dependency.
class Element{
  constructor(tag,doc){
    this.tagName=this.nodeName=tag.toUpperCase()
    this.nodeType=tag==='#text'?3:1
    this.ownerDocument=doc
    this.nodes=[];this.style={setProperty(k,v){this[k]=v},removeProperty(k){delete this[k]}};this.attrs={};this.events={}
    this.namespaceURI='http://www.w3.org/1999/xhtml'
  }
  get options(){return this.tagName==='SELECT'?this.nodes.filter(n=>n.tagName==='OPTION'):undefined}
  get firstChild(){return this.nodes[0]||null}
  get lastChild(){return this.nodes.at(-1)||null}
  get nextSibling(){return this.parentNode?.nodes[this.parentNode?.nodes.indexOf(this)+1]||null}
  set textContent(s){this.text=s;this.nodes=[]}
  get textContent(){return [this.nodeValue||this.text,...this.nodes.map(n=>n.textContent)].join('')}
  appendChild(n){this.nodes.push(n);n.parentNode=this;return n}
  insertBefore(n,b){this.nodes.splice(this.nodes.indexOf(b),0,n);n.parentNode=this}
  removeChild(n){this.nodes.splice(this.nodes.indexOf(n),1);n.parentNode=null}
  setAttribute(k,v){this.attrs[k]=String(v)}
  removeAttribute(k){delete this.attrs[k]}
  addEventListener(k,f,c){if(!c)this.events[k]=f}
  removeEventListener(){}
  focus(){}
  showModal(){}
  close(){}
  querySelectorAll(selector){
    const radio=/^input\[name="(.+)"\]\[type="radio"\]$/.exec(selector)
    return radio?this.flat().filter(x=>x.type==='radio'&&x.name===radio[1]):[]
  }
  flat(){return [this,...this.nodes.flatMap(n=>n.flat())]}
}
export function createTestRoot(url){
  globalThis.document={nodeType:9,createElement:n=>new Element(n,document),createElementNS:(_,n)=>new Element(n,document),createTextNode:v=>Object.assign(new Element('#text',document),{nodeValue:v}),addEventListener(){},removeEventListener(){}}
  const root=new Element('div',document)
  document.getElementById=()=>root
  document.documentElement=new Element('html',document)
  globalThis.location=new URL(url)
  globalThis.window=document.defaultView={document,location,HTMLIFrameElement:class{},addEventListener(){},removeEventListener(){}}
  return root
}
