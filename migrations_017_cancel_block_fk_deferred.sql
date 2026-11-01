-- 017: the override trigger links the cancelling block before it is inserted, so check that link at commit.
alter table public.waitlist drop constraint if exists waitlist_cancel_block_id_fkey;
alter table public.waitlist add constraint waitlist_cancel_block_id_fkey foreign key (cancel_block_id) references public.holds on delete set null deferrable initially deferred;
