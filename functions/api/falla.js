import {fault} from '../lib/web.mjs';
export const onRequest = ({request, env}) => fault(request, env);
