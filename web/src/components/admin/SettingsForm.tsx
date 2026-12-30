"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./SettingsForm.module.css";

export type SettingField = {
  key: string;
  label: string;
  description: string;
  type: "string" | "emails" | "url" | "boolean";
  group: string;
  placeholder?: string;
};

const COPY: Record<string, string> = {
  Notifications: "Internal emails for the team. Enter one or more inboxes, separated by commas.",
  "Customer email": "These messages go to customers, not staff.",
  Billing: "Defaults for company invoices and payment terms.",
  Sales: "Optional scheduling for high-volume company leads.",
};

const ERR_EMAIL = "Enter valid email addresses separated by commas.";
function emailError(value: string) {
  return value.split(",").map(s=>s.trim()).filter(Boolean).some(s=>!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)) ? ERR_EMAIL : "";
}

export function SettingsForm({fields,values}:{fields:SettingField[];values:Record<string,string>}) {
  const router = useRouter();
  const [state,setState]=useState(values);
  const [saved,setSaved]=useState(values);
  const [errors,setErrors]=useState<Record<string,string>>({});
  const [busy,setBusy]=useState(false);
  const [msg,setMsg]=useState<{tone:"ok"|"err";text:string}|null>(null);
  const saving=useRef(false);
  const groupOf=(f:SettingField)=>f.key==="order_emails_enabled"?"Customer email":f.group;
  const groups=[...new Set(fields.map(groupOf))];
  const changed=fields.filter(f=>(state[f.key]??"").trim()!==(saved[f.key]??"").trim());
  async function save() {
    if(saving.current||!changed.length)return;
    const invalid=changed.find(f=>f.type==="emails"&&emailError(state[f.key]??""));
    if(invalid){
      setErrors(e=>({...e,[invalid.key]:ERR_EMAIL}));
      document.getElementById(invalid.key)?.focus();
      return;
    }
    const updates=Object.fromEntries(changed.map(f=>[f.key,(state[f.key]??"").trim()]));
    saving.current=true;setBusy(true);setMsg(null);
    try {
      const res=await fetch("/api/admin/settings",{method:"PATCH",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({settings:updates})});
      if(!res.ok){
        const d=await res.json().catch(()=>({}));
        setMsg({tone:"err",text:typeof d.error==="string"?d.error:"Could not save settings."});
        return;
      }
      setSaved(v=>({...v,...updates}));
      setMsg({tone:"ok",text:"Settings saved."});
      router.refresh();
    }catch{
      setMsg({tone:"err",text:"Could not reach RoofDrafts. Your changes are still here. Try saving again."});
    }finally{saving.current=false;setBusy(false);}
  }
  const set=(key:string,value:string)=>{
    setState(v=>({...v,[key]:value}));
    setErrors(v=>v[key]?{...v,[key]:""}:v);
    setMsg(null);
  };
  return <form className={styles.form} onSubmit={e=>{e.preventDefault();void save();}} aria-label="RoofDrafts settings">
    <div className={styles.cards}>
      {groups.map((group,i)=><section key={group} className={styles.card} aria-labelledby={"rd-setting-group-"+i}>
        <h2 id={"rd-setting-group-"+i}>{group==="Notifications"?"Staff alerts":group}</h2>
        <p className={styles.intro}>{COPY[group]}</p>
        <div className={styles.fields}>
          {fields.filter(f=>groupOf(f)===group).map(f=>{
            const shown=state[f.key]??"";
            const error=errors[f.key];
            const described=f.key+"-help"+(error?" "+f.key+"-error":"");
            return <div className={styles.field} key={f.key}>
              {f.type==="boolean"?<label className={styles.toggle}>
                <input id={f.key} type="checkbox" checked={shown==="true"} disabled={busy} aria-describedby={described}
                  onChange={e=>set(f.key,e.target.checked?"true":"false")} />
                {f.label}
              </label>:<>
                <label htmlFor={f.key}>{f.label}</label>
                <input id={f.key} type="text" inputMode={f.type==="emails"?"email":f.type==="url"?"url":undefined}
                  autoComplete="off" autoCapitalize="none" spellCheck={false} value={shown}
                  placeholder={f.placeholder} disabled={busy} aria-describedby={described} aria-invalid={!!error}
                  onBlur={()=>{if(f.type==="emails")setErrors(v=>({...v,[f.key]:emailError(shown)}));}}
                  onChange={e=>set(f.key,e.target.value)}/>
              </>}
              <p className={styles.hint} id={f.key+"-help"}>{f.description}</p>
              {error?<p id={f.key+"-error"} className={styles.error} role="alert">{error}</p>:null}
            </div>;
          })}
        </div>
      </section>)}
    </div>
    <div className={styles.actions}>
      <button type="submit" className="nj2-btn nj2-btn-brand" disabled={busy||!changed.length}>{busy?"Saving…":"Save changes"}</button>
      <span className={styles.feedback} role="status" aria-live="polite" data-error={msg?.tone==="err"?"yes":"no"}>{msg?.text??(changed.length?"Unsaved changes":"")}</span>
    </div>
  </form>;
}
