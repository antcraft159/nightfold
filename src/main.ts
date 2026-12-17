import './style.css';
import { App } from './ui/App';

const app = new App(document.querySelector<HTMLElement>('#app')!);
// 자동 시험에서만 쓰는 통로. 배포 빌드에는 들어가지 않는다.
if (import.meta.env.DEV) Object.assign(window, { __nightfold: app });
