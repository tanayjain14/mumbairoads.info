import metaFixtureJson from "./meta.fixture.json";
import projectsFixtureJson from "./projects.fixture.json";
import roadsFixtureJson from "./roads.fixture.geojson";
import tendersFixtureJson from "./tenders.fixture.json";
import type { Meta, Project, RoadsGeoJson, TendersFile } from "../types";

export const projectsFixture = projectsFixtureJson as Project[] satisfies Project[];
export const roadsFixture = roadsFixtureJson satisfies RoadsGeoJson;
export const metaFixture = metaFixtureJson satisfies Meta;
export const tendersFixture = tendersFixtureJson satisfies TendersFile;
