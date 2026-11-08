"""Finite real native sprites for the independent plants package consumers."""
from __future__ import annotations
import argparse
from datetime import datetime,timezone
import json
from pathlib import Path
import sys
WORK=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(WORK/'pipeline/src'),str(WORK/'.build/dependencies/pylibs')]
from stardew_guide.data.cooking_sources import load
from stardew_guide.data.mobile_plants import icon_objects
from stardew_guide.data.source_json import read_source_json
from collect_cooking_icons import XnbTextures,collect_profile,exported_texture,specifications
from collect_mobile_equipment_icons import declared_textures


def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--game-root',type=Path,required=True);parser.add_argument('--output',type=Path,required=True);args=parser.parse_args()
 from PIL import Image
 game=args.game_root.resolve();sources={p:load(WORK,p)for p in ('vanilla','modded')};specs={}
 if not args.output.resolve().is_relative_to((WORK/'data_sources').resolve()):raise ValueError('Plant icon evidence belongs below data_sources')
 for profile,source in sources.items():
  folder=WORK/'data_sources/2026-10-02'/('vanilla'if profile=='vanilla'else'runtime')
  extracted=dict(trees=read_source_json(folder/'Data_FruitTrees.json'),bushes={}if profile=='vanilla'else read_source_json(folder/'furyx639.CustomBush_Data.json'),
   crops=read_source_json(folder/'Data_Crops.json'),extras={}if profile=='vanilla'else read_source_json(folder/'spacechase0.SpaceCore_CropExtensionData.json'))
  wanted=icon_objects(source_root=WORK,profile=profile,sources=source,extracted=extracted)
  specs[profile]=specifications(dict(items=[dict(id=item)for item in sorted(wanted)]),source['assets']['Data/Objects'])
 loads,edits=declared_textures(game,{row['sourceTexture']for row in specs['modded'].values()})
 native=XnbTextures(game)
 def runtime(asset):
  try:path=exported_texture(game/'patch export',asset)
  except FileNotFoundError:
   candidates={path for path in loads.get(asset,set())if path.is_file()}
   if len(candidates)!=1 or asset in edits:raise ValueError('Missing final plants texture export: '+asset)
   path=next(iter(candidates))
  with Image.open(path)as value:return value.convert('RGBA'),path
 profiles={}
 for profile in ('vanilla','modded'):
  profiles[profile]=collect_profile(profile,specs[profile],native.read if profile=='vanilla'else runtime)
  for item,entry in profiles[profile]['items'].items():entry['sourceRefs'].append('2026-10-02:'+('vanilla/'if profile=='vanilla'else'runtime/')+'Data_Objects.json#'+item[3:])
  print(profile,len(profiles[profile]['items']),'native plants icons',flush=True)
 from System.Diagnostics import FileVersionInfo
 version=str(FileVersionInfo.GetVersionInfo(str(game/'Stardew Valley.dll')).FileVersion)
 if version!='1.6.15.24356':raise ValueError('Matched plant sprite version required')
 result=dict(schemaVersion=1,sourceId='mobile-plants-icons',gameVersion=version,capturedAt=datetime.now(timezone.utc).isoformat(),profiles=profiles)
 with args.output.resolve().open('w',encoding='utf8')as stream:json.dump(result,stream,ensure_ascii=False,separators=(',',':'))


if __name__=='__main__':main()
