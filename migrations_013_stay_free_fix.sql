-- 013: 012 added a 3-arg stay_free with a default, which made 2-arg calls ambiguous. Drop the old 2-arg version.
drop function if exists private.stay_free(uuid, daterange);
