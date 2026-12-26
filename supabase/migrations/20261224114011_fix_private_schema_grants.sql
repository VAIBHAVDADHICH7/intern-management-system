-- Allow authenticated RLS policies and task triggers to evaluate private.is_supervisor()
-- Note: `private` schema is not exposed in PostgREST API schemas (`public`, `graphql_public`).

grant usage on schema private to authenticated;
revoke all on all functions in schema private from public;
grant execute on function private.is_supervisor() to authenticated;
grant execute on function private.protect_intern_task_fields() to authenticated;
