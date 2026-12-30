import { mount as mountApp } from 'svelte';
import './app.css';
import App from './ui/App.svelte';

mountApp(App, { target: document.getElementById('app')! });

// dev only: inspect the mount from the browser console
if (import.meta.env.DEV) (window as any).__mount = (await import('./mount/controller.svelte')).mount;
if (import.meta.env.DEV) (window as any).__app = (await import('./app/store.svelte')).app;
