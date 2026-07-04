declare module "*.geojson" {
  const value: import("./types").RoadsGeoJson;
  export default value;
}
