import {shareImg} from '../../lib/web.mjs';
export const onRequestGet = ({request, env, params}) => shareImg(request, env, params.id);
