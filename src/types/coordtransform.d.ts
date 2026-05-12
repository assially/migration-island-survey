declare module 'coordtransform' {
  const coordtransform: {
    wgs84togcj02: (lng: number, lat: number) => [number, number]
  }
  export default coordtransform
}
