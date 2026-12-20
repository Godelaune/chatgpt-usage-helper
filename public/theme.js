// Apply the saved scheme before the first paint. CSS follows the browser in auto mode.
{
  const root=document.documentElement
  const key='quota.theme'
  try{
    const saved=localStorage.getItem(key)
    if(saved==='light'||saved==='dark') root.style.colorScheme=saved
  }catch{ /* Storage may be disabled. */ }

  document.addEventListener('DOMContentLoaded',()=>{
    const select=document.getElementById('theme')
    select.value=root.style.colorScheme||'auto'
    select.onchange=()=>{
      root.style.colorScheme=select.value==='auto'?'':select.value
      try{
        if(select.value==='auto') localStorage.removeItem(key)
        else localStorage.setItem(key,select.value)
      }catch{ /* The selection still applies to this page. */ }
    }
  })
}
