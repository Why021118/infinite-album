"""Emit a self-contained, signable Xcode project without third-party generators."""
import json, shutil, subprocess, sys
from pathlib import Path

target=Path("Release/iPhone 1.0.1")
project=target/"PhotoLocal.xcodeproj"
project.mkdir(parents=True,exist_ok=True)
subprocess.run([sys.executable,"Scripts/package.py",target],check=True)
objects={}
def obj(isa,**attrs):
    key=f'{len(objects)+1:024X}'
    objects[key]=dict(isa=isa,**attrs)
    return key
def configs(settings):
    items=[obj("XCBuildConfiguration",name=name,buildSettings=settings) for name in ("Debug","Release")]
    return obj("XCConfigurationList",buildConfigurations=items,defaultConfigurationIsVisible=0,defaultConfigurationName="Release")
files=[];resources=[];items=[]
def ref(path,kind,group=None):
    node=obj("PBXFileReference",lastKnownFileType=kind,path=path,sourceTree="<group>")
    items.append(node)
    if group is not None:group.append(obj("PBXBuildFile",fileRef=node))
for folder in ["Apple","iOS","Core"]:
    for src in sorted(Path("Sources",folder).glob("*")):
        if folder=="Core" and src.stem!="Metrics":continue
        shutil.copy2(src,target/src.name)
        ref(src.name,{".swift":"sourcecode.swift",".cpp":"sourcecode.cpp.cpp",".h":"sourcecode.c.h"}[src.suffix],None if src.suffix==".h" else files)
ref("index.html","text.html",resources)
ref("Samples","folder",resources)
assets=target/"Images.xcassets"/"AppIcon.appiconset"
assets.mkdir(parents=True,exist_ok=True)
shutil.copy2("Assets/Interface/Local-iOS.png",assets/"Local.png")
(assets/"Contents.json").write_text(json.dumps({"images":[dict(filename="Local.png",idiom="universal",platform="ios",size="1024x1024")],"info":{"author":"xcode","version":1}}))
ref("Images.xcassets","folder.assetcatalog",resources)
def phase(name,files):
    return obj("PBX"+name+"BuildPhase",buildActionMask=2147483647,files=files,runOnlyForDeploymentPostprocessing=0)
binary=obj("PBXFileReference",explicitFileType="wrapper.application",path="PhotoLocal.app",sourceTree="BUILT_PRODUCTS_DIR")
products=obj("PBXGroup",children=[binary],name="Products",sourceTree="<group>")
main=obj("PBXGroup",children=items+[products],sourceTree="<group>")
settings=dict(SDKROOT="iphoneos",SUPPORTED_PLATFORMS="iphoneos iphonesimulator",IPHONEOS_DEPLOYMENT_TARGET="17.0",
    TARGETED_DEVICE_FAMILY="1,2",CLANG_CXX_LANGUAGE_STANDARD="c++17",CLANG_ENABLE_MODULES="YES",
    PRODUCT_BUNDLE_IDENTIFIER="local.photolocal.studio.ios",PRODUCT_NAME="PhotoLocal",SWIFT_VERSION="6.0",
    GENERATE_INFOPLIST_FILE="YES",INFOPLIST_KEY_CFBundleDisplayName="无限相册",INFOPLIST_KEY_UILaunchScreen_Generation="YES",
    INFOPLIST_KEY_UIApplicationSceneManifest_Generation="YES",
    INFOPLIST_KEY_UISupportedInterfaceOrientations="UIInterfaceOrientationPortrait UIInterfaceOrientationLandscapeLeft UIInterfaceOrientationLandscapeRight UIInterfaceOrientationPortraitUpsideDown",
    INFOPLIST_KEY_NSCameraUsageDescription="仅在你拍摄照片时使用相机。",
    INFOPLIST_KEY_NSPhotoLibraryUsageDescription="读取你选择的照片以在本机测评和编辑。",
    SWIFT_OBJC_BRIDGING_HEADER="Metrics.h",CURRENT_PROJECT_VERSION="101",MARKETING_VERSION="1.0.1",
    ASSETCATALOG_COMPILER_APPICON_NAME="AppIcon",CODE_SIGN_STYLE="Automatic",OTHER_LDFLAGS=["-lsqlite3","-lc++"])
app=obj("PBXNativeTarget",name="PhotoLocal",productName="PhotoLocal",buildConfigurationList=configs(settings),
        buildPhases=[phase("Sources",files),phase("Frameworks",[]),phase("Resources",resources)],buildRules=[],
        dependencies=[],productReference=binary,productType="com.apple.product-type.application")
root=obj("PBXProject",buildConfigurationList=configs({}),compatibilityVersion="Xcode 14.0",developmentRegion="zh-Hans",
    knownRegions=["zh-Hans","Base"],mainGroup=main,productRefGroup=products,projectDirPath="",projectRoot="",targets=[app])
def strings(value):
    if isinstance(value,dict):return {k:strings(v) for k,v in value.items()}
    if isinstance(value,list):return [strings(v) for v in value]
    return str(value)
(project/"project.pbxproj").write_text(json.dumps(strings(dict(archiveVersion=1,classes={},objectVersion=56,objects=objects,rootObject=root)),indent=2))
