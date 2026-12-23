import fs from 'node:fs'
import {createRequire} from 'node:module'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {jsxSections,styleSources} from './src/manifest.mjs'
const require=createRequire(import.meta.url)
function compiler(){
  try{return require('typescript')}catch{}
  const root=join(process.env.USERPROFILE||'.','AppData/Local/Programs/Microsoft VS Code')
  if(fs.existsSync(root))for(const ver of fs.readdirSync(root).reverse()){
    try{return require(join(root,ver,'resources/app/extensions/node_modules/typescript/lib/typescript.js'))}catch{}
  }
}
// Resolve from the project rather than the shell's working directory.
const project=fileURLToPath(new URL('.',import.meta.url))
const read=p=>fs.readFileSync(join(project,p),'utf8')
const ts=compiler()
const src=jsxSections.map(files=>files.map(f=>read('src/'+f)).join('')).join('\n')
const marker='// '+createHash('sha256').update(src).digest('hex')
if(ts){
  const res=ts.transpileModule(src,{fileName:'app.jsx',reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022}})
  if(res.diagnostics.length)throw Error(res.diagnostics.map(d=>d.messageText+' '+src.slice(d.start-60,d.start+90)).join('\n'))
  fs.writeFileSync(join(project,'public/app.js'),marker+'\n'+res.outputText)
}else if(!read('public/app.js').startsWith(marker))throw Error('Для сборки JSX установите TypeScript через npm install --no-save typescript')
const css=Buffer.concat(styleSources.map(f=>fs.readFileSync(join(project,'src',f))))
fs.writeFileSync(join(project,'public/style.css'),css)
console.log('React · VAS готов')
