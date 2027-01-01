import {sharePage} from '../lib/web.mjs';
export const onRequestGet = ({request, env, params}) => sharePage(request, env, params.id);
