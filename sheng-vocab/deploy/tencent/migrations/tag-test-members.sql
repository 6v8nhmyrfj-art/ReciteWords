begin;
create function rw_private.tag_test_member() returns trigger language plpgsql security definer set search_path='' as $$begin
 if exists(select 1 from auth.users where id=new.user_id and raw_app_meta_data->>'rw_preview'='true') then new.is_test:=true;new.test_active:=false;end if;return new;
end $$;
revoke all on function rw_private.tag_test_member() from public,anon,authenticated;
create trigger rw_tag_test_member before insert on public.rw_members for each row execute function rw_private.tag_test_member();
commit;
