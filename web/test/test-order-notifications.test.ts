import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks=vi.hoisted(()=>({findOrder:vi.fn(),send:vi.fn(),lifecycle:vi.fn(),getEmails:vi.fn(),getBool:vi.fn()}));
vi.mock('@/lib/prisma',()=>({prisma:{order:{findUnique:mocks.findOrder},auditLog:{createMany:vi.fn()}}}));
vi.mock('@/lib/email',()=>({getEmailer:()=>({send:mocks.send}),notifyOrderEvent:mocks.lifecycle}));
vi.mock('@/lib/settings',()=>({getEmails:mocks.getEmails,getBool:mocks.getBool}));
import { alertBulkOrders, alertNewOrder, notifyForOrder } from '@/lib/notify';

describe('internal test orders never trigger external notifications',()=>{
 beforeEach(()=>{vi.clearAllMocks();mocks.getBool.mockResolvedValue(true);mocks.getEmails.mockResolvedValue(['staff@roofdrafts.test']);});
 it.each([['qa@fixture.invalid',false],['test@example.net',true],['flagged@fixture.local',true]])('suppresses all three order notification paths (%s)',async(email,isTestAccount)=>{
   mocks.findOrder.mockResolvedValue({id:'fixture',user:{email,isTestAccount}});
   await notifyForOrder('fixture','received');
   await alertNewOrder('fixture');
   await alertBulkOrders(['RD-QA'],'Fixture',email,['fixture']);
   expect(mocks.lifecycle).not.toHaveBeenCalled();
   expect(mocks.send).not.toHaveBeenCalled();
 });
});
