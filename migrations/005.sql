CREATE TABLE bpl_results(
 cycle integer NOT NULL CHECK(cycle>=0),
 game integer NOT NULL CHECK(game>0),
 first integer NOT NULL CHECK(first>=0),
 second integer NOT NULL CHECK(second>=0),
 PRIMARY KEY(cycle,game)
);
CREATE UNIQUE INDEX bpl_live_cycle ON bpl_results(cycle) WHERE cycle>0;
