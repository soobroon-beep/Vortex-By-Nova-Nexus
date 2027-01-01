import {share} from '../lib/web.mjs';
export const onRequest = ({request, env}) => share(request, env);
