import {defineConfig,loadEnv} from "vite";
import {signupMiddleware} from "./server/signup.mjs";
export default defineConfig(({mode})=>{
 const env=loadEnv(mode,process.cwd(),"");
 return {server:{host:"127.0.0.1",port:5173,strictPort:true,fs:{deny:[".env",".env.*","*.pem","*.crt","*.key","**/.git/**","**/server/**"]}},plugins:[{name:"ruach-local-signup",configureServer(server){server.middlewares.use(signupMiddleware(env));}}]};
});
