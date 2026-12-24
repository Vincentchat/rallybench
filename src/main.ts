/** Entry of the page. Everything else is in src/app; the parameters of the address (?film=150, ?auto=1&s=200, …) are described in src/app/params.ts. */
import { params } from './app/choice';                                                                    // first: the renderer has to know the stage when it is loaded
import { App } from './app/app';

new App(document.getElementById('view') as HTMLCanvasElement, params).start();
