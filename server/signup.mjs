import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { validateSignup, authAddress } from "../shared/identity.mjs";

const PROJECT = "https://xrilonxrcsxnrfvmhfdx.supabase.co";
const ORIGIN = "http://127.0.0.1:5173";
export function signupMiddleware(env) {
  const attempts = [];
  const reply = (res, status, body) => {
    res.writeHead(status, {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});
    res.end(JSON.stringify(body));
  };
  return async (req,res,next) => {
    if(req.url !== "/api/signup") return next();
    if(req.method !== "POST") return reply(res,405,{error:"POST만 허용됩니다."});
    if(req.headers.origin !== ORIGIN || req.headers.host !== "127.0.0.1:5173") return reply(res,403,{error:"로컬 실행 환경에서만 사용할 수 있습니다."});
    if(!req.headers["content-type"]?.startsWith("application/json")) return reply(res,415,{error:"JSON 요청만 허용됩니다."});
    const now=Date.now();
    while(attempts.length && attempts[0]<now-15*60*1000) attempts.shift();
    if(attempts.length>=10) return reply(res,429,{error:"가입 요청 한도에 도달했습니다. 잠시 후 다시 시도하세요."});
    attempts.push(now);
    if(env.VITE_SUPABASE_URL!==PROJECT || !env.SUPABASE_SECRET_KEY?.startsWith("sb_secret_")) return reply(res,503,{error:"로컬 서버 환경 설정이 필요합니다."});
    let userId;
    let admin;
    try {
      let raw="";
      for await(const chunk of req){
        raw+=chunk.toString();
        if(Buffer.byteLength(raw)>8192) return reply(res,413,{error:"입력값이 너무 큽니다."});
      }
      let body;
      try{body=validateSignup(JSON.parse(raw));}catch{return reply(res,400,{error:"이름, 실제 날짜, 전화번호 뒤 4자리, 8~72바이트 비밀번호 및 동의를 확인하세요."});}
      admin=createClient(PROJECT,env.SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
      const loginId="rw-"+randomBytes(10).toString("hex");
      const auth=await admin.auth.admin.createUser({email:authAddress(loginId),password:body.password,email_confirm:true});
      if(auth.error||!auth.data.user) return reply(res,502,{error:"인증 계정 생성에 실패했습니다. 운영자에게 문의하세요."});
      userId=auth.data.user.id;
      const saved=await admin.from("beta_accounts").insert({user_id:userId,name:body.name,birth_date:body.birth_date,phone_last4:body.phone_last4,login_id:loginId,notice_version:"beta-local-v1"});
      if(saved.error){
        await admin.auth.admin.deleteUser(userId);
        return reply(res,502,{error:"가입 정보 저장에 실패했습니다. 운영자에게 문의하세요."});
      }
      return reply(res,201,{login_id:loginId});
    }catch{
      if(userId&&admin){try{await admin.auth.admin.deleteUser(userId);}catch{/* operator reconciliation required */}}
      return reply(res,500,{error:"가입 처리 실패. 운영자에게 문의하세요."});
    }
  };
}
