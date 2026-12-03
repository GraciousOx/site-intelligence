import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { SourceOntologyMap } from './source-ontology-map';
import type { SiteIntelligenceService } from '../services/site-intelligence-service';
const catalogue = vi.hoisted(() => vi.fn<SiteIntelligenceService['getSourceCatalogue']>());
vi.mock('../services/service-provider', () => ({ useService: () => ({getSourceCatalogue: catalogue}) }));
beforeEach(() => {
  catalogue.mockResolvedValue({data:{health:[
    {source:'erp', label:'ERP',state:'fresh',asOf:'2026-12-03T07:52:00+01:00'},
    {source:'transport',label:'Transport',state:'unavailable',asOf:'2026-12-03T07:40:00+01:00'},
  ]},meta:{freshness:[],simulated:true,traceId:'ontology-test'}});
});
function mount() {
  return render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><SourceOntologyMap /></QueryClientProvider>);
}
it('selects a source and preserves its supplied status and timestamp', async () => {
  mount();
  fireEvent.click(await screen.findByRole('button',{name:'Transport: unavailable. View source details'}));
  const details=within(screen.getByRole('complementary',{name:'Source details'}));
  expect(details.getByRole('heading',{name:'Transport'})).toBeInTheDocument();
  expect(details.getByText('unavailable')).toBeInTheDocument();
  expect(details.getByText('2026-12-03T07:40:00+01:00')).toBeInTheDocument();
});
it('lets the reader pause motion and inspect the same catalogue as a table',async()=>{
  mount();
  await screen.findByRole('button',{name:'ERP: fresh. View source details'});
  fireEvent.click(screen.getByRole('button',{name:'Pause motion'}));
  expect(screen.getByRole('button',{name:'Resume motion'})).toHaveAttribute('aria-pressed','true');
  fireEvent.click(screen.getByRole('button',{name:'Table',exact:true}));
  expect(screen.getByRole('table')).toHaveTextContent('Transport');
  fireEvent.click(within(screen.getByRole('table')).getByRole('button',{name:'Transport'}));
  expect(within(screen.getByRole('complementary',{name:'Source details'})).getByRole('heading',{name:'Transport'})).toBeInTheDocument();
});
it('does not invent sources for an empty catalogue',async()=>{
  catalogue.mockResolvedValue({data:{health:[]},meta:{freshness:[],simulated:true,traceId:'empty'}});
  mount();
  expect(await screen.findByText('No source records were supplied.')).toBeInTheDocument();
  expect(screen.queryByRole('group',{name:'Source ontology map'})).not.toBeInTheDocument();
});
it('offers a retry when the catalogue is unavailable',async()=>{
  catalogue.mockRejectedValueOnce(new Error('Offline'));
  mount();
  fireEvent.click(await screen.findByRole('button',{name:'Refresh source status'}));
  expect(await screen.findByRole('button',{name:'ERP: fresh. View source details'})).toBeInTheDocument();
});
