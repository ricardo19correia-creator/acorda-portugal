"""Generate the lightweight interactive SVG geometry from CAOP 2025.
Usage: python scripts/build-portugal-territory-map.py /path/to/caop2025.geojson
Source: Direção-Geral do Território (DGT), CAOP2025, Distrito/Ilha.
CC BY 4.0; reprojected, simplified, archipelagos shown in separate insets.
Query: https://services.arcgis.com/CCZiGSEQbAxxFVh3/arcgis/rest/services/CamadaCAOP2025DistritosIlhas/FeatureServer/0/query
where=1=1&outFields=DI,Distrito_Ilha&returnGeometry=true&outSR=4326&maxAllowableOffset=0.0012&geometryPrecision=5&f=geojson
"""
import json, math, sys
from pathlib import Path
src = json.loads(Path(sys.argv[1]).read_text())
features = {f["properties"]["DI"]: f for f in src["features"]}
assert set(features) == {f"{i:02}" for i in range(1,19)} | {"31","32"} | {str(i) for i in range(41,50)}

def polygons(f):
    g=f["geometry"]
    return g["coordinates"] if g["type"]=="MultiPolygon" else [g["coordinates"]]

def area(r):
    return sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(r,r[1:]+r[:1]))/2

def make_projection(polys, rect):
    # Equidistant local longitude/latitude projection. No shape-stretching.
    coords=[p for poly in polys for p in poly[0]]
    lat=(min(p[1] for p in coords)+max(p[1] for p in coords))/2
    c=math.cos(math.radians(lat)); xs=[p[0]*c for p in coords]; ys=[-p[1] for p in coords]
    x,y,w,h=rect
    minx,maxx,miny,maxy=min(xs),max(xs),min(ys),max(ys)
    scale=min(w/(maxx-minx),h/(maxy-miny))
    ox=x+(w-(maxx-minx)*scale)/2; oy=y+(h-(maxy-miny)*scale)/2
    return lambda p: (round(ox+(p[0]*c-minx)*scale,1),round(oy+(-p[1]-miny)*scale,1))

def inside(p,ring):
    x,y=p; result=False
    for a,b in zip(ring,ring[1:]+ring[:1]):
        if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]: result=not result
    return result

def dist2(p,a,b):
    vx,vy=b[0]-a[0],b[1]-a[1]; den=vx*vx+vy*vy
    t=max(0,min(1,((p[0]-a[0])*vx+(p[1]-a[1])*vy)/den)) if den else 0
    return (p[0]-a[0]-t*vx)**2+(p[1]-a[1]-t*vy)**2

def anchor(ring):
    # Find a point well inside the real district, not a bounding box centre.
    x0,x1=min(p[0] for p in ring),max(p[0] for p in ring)
    y0,y1=min(p[1] for p in ring),max(p[1] for p in ring)
    edges=list(zip(ring,ring[1:]+ring[:1]))
    best=(ring[0],-1)
    for i in range(1,19):
        for j in range(1,19):
            p=(x0+(x1-x0)*i/19,y0+(y1-y0)*j/19)
            if inside(p,ring):
                d=min(dist2(p,a,b) for a,b in edges)
                if d>best[1]: best=p,d
    return [round(v,1) for v in best[0]]

def path(polys,proj,minimum=.22):
    out=[]
    for poly in polys:
        for i,ring in enumerate(poly):
            r=[proj(p) for p in ring]; clean=[]
            for p in r:
                if not clean or p!=clean[-1]:clean.append(p)
            if len(clean)<4 or abs(area(clean))<minimum:continue
            out.append("M"+"L".join(f"{x:g} {y:g}" for x,y in clean[:-1])+"Z")
    return "".join(out)

main=[features[f"{i:02}"] for i in range(1,19)]
mainproj=make_projection([p for f in main for p in polygons(f)],(183,30,268,457))
short={"Viana do Castelo":"Viana","Castelo Branco":"C. Branco","Vila Real":"Vila Real","Portalegre":"Portalegre","Bragança":"Bragança"}
data=[]
for f in main:
    ps=polygons(f); nm=f["properties"]["Distrito_Ilha"]; largest=max(ps,key=lambda p:abs(area(p[0])))
    x,y=anchor([mainproj(p) for p in largest[0]])
    data.append({"name":nm,"label":short.get(nm,nm),"d":path(ps,mainproj),"x":x,"y":y})
def arch(ids,rect):
    ps=[p for id in ids for p in polygons(features[id])]; project=make_projection(ps,rect)
    return [{"name":features[id]["properties"]["Distrito_Ilha"],"d":path(polygons(features[id]),project,.045)} for id in ids]
azores=[
    *arch(["48","49"],(20,59,145,67)),
    *arch(["43","44","45","46","47"],(16,157,150,62)),
    *arch(["41","42"],(19,246,145,63)),
]
# Madeira e Porto Santo (northern archipelago), Desertas and Selvagens.
madeira_polys=[p for id in ["31","32"] for p in polygons(features[id])]
north=[p for p in madeira_polys if max(q[1] for q in p[0])>31]
south=[p for p in madeira_polys if max(q[1] for q in p[0])<31]
madeira=[
    {"name":"Madeira, Porto Santo e Desertas","d":path(north,make_projection(north,(17,358,151,73)),.045)},
    {"name":"Ilhas Selvagens","d":path(south,make_projection(south,(102,447,56,36)),.035)},
]
assert len(data)==18 and all(x["d"] for x in data)
assert len(azores)==9 and all(x["d"] for x in azores)
assert all(x["d"] for x in madeira)
out={"source":"DGT — CAOP 2025, Distrito / Ilha (CC BY 4.0; projeção e simplificação adaptadas)","mainland":data,"azores":azores,"madeira":madeira}
Path("app/rankings/portugal-territories.json").write_text(json.dumps(out,ensure_ascii=False,separators=(",",":"))+"\n")
print("Generated 18 districts, 9 Azorean islands, 2 Madeira inset groups;",len(json.dumps(out)),"characters")
