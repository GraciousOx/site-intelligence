import { act, fireEvent, render, waitFor, cleanup } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, expect, it } from 'vitest';
import { AppShell } from '../../app/app';
import { AppProviders, useShellStore } from '../../app/providers';
import { appRoutes } from '../../app/router';

afterEach(()=>{
  cleanup();
  Reflect.deleteProperty(HTMLDialogElement.prototype,'showModal');
  Reflect.deleteProperty(HTMLDialogElement.prototype,'close');
  useShellStore.getState().resetShell();
});

it('opens the scoped case, links all lenses, previews, reverts, hands off approval and returns to the network workspace',async()=>{
  const router=createMemoryRouter([{path:'/',element:<AppShell/>,children:appRoutes}]);
  const container=document.createElement('div');
  document.body.append(container);
  await act(async()=>{render(<AppProviders><RouterProvider router={router}/></AppProviders>,{container})});
  const find=(selector:string)=>container.querySelector(selector);
  const click=(selector:string)=>fireEvent.click(find(selector)!);
  const key=(key:string)=>fireEvent.keyDown(window,{key});
  await waitFor(()=>expect(find('.si-summary')).toBeTruthy(),{timeout:12000});
  expect(find('.si-summary')?.textContent).toContain('2,257,000');
  expect(find('.si-scene')?.getAttribute('aria-label')).toContain('PLT-BRN');
  click('.zone[aria-label^="Receiving"]');
  expect(find('aside')?.textContent).toContain('PO-45011884');
  key('2');
  expect(find('.node[aria-label^="Assembly"]')).toBeTruthy();
  key('o');
  expect(find('.si-scene')?.getAttribute('aria-label')).toContain('Synthesis');
  click('.edge');
  expect(find('aside')?.textContent).toContain('Supplies');
  key('Escape');
  click('[aria-label="Workflows"]');
  const preview=[...container.querySelectorAll('button')].find(b=>b.textContent==='Simulate on Twin')!;
  fireEvent.click(preview);
  expect(find('[data-preview=true]')).toBeTruthy();
  expect(find('.edge .stream')).toBeTruthy();
  key('Escape');
  expect(find('[data-preview=false]')).toBeTruthy();
  expect(find('aside')?.textContent).toContain('Awaiting approval');
  // jsdom has no native modal implementation.
  Object.defineProperties(HTMLDialogElement.prototype,{
    showModal:{configurable:true,value:function(this:HTMLDialogElement){this.open=true}},
    close:{configurable:true,value:function(this:HTMLDialogElement){this.open=false}},
  });
  fireEvent.change(find('aside select')!,{target:{value:'USR-03'}});
  await waitFor(()=>expect(find('aside .action')?.textContent).toContain('Review and execute'),{timeout:10000});
  click('aside .action');
  expect(find('dialog .action')?.hasAttribute('disabled')).toBe(true);
  fireEvent.change(find('dialog textarea')!,{target:{value:'Reviewed service kit deferral with the planner.'}});
  click('dialog .action');
  await waitFor(()=>expect(find('.si-toast')?.textContent).toContain('Simulated writes complete'),{timeout:7000});
  expect(find('.si-toast a')?.getAttribute('href')).toBe('/audit');
  await waitFor(()=>expect(find('.si-delta')?.textContent).toContain('2,257,000'),{timeout:7000});
  click('[aria-label="Workspace menu"]');
  click('aside a[href="/canvas"]');
  await waitFor(()=>expect(find('nav[aria-label="Primary"]')).toBeTruthy());
  expect(find('.si-board')).toBeNull();
  router.dispose();
},40000);
