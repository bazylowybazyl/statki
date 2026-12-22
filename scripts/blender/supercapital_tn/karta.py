"""Render na karcie graficznej. Ustawienia urządzeń nie zapisują się w pliku .blend, więc każdy skrypt włącza je sam."""
import bpy


def wlacz(sc):
    pref = bpy.context.preferences.addons['cycles'].preferences
    try:
        pref.compute_device_type = 'OPTIX'
        pref.refresh_devices()
        for d in pref.devices:
            d.use = d.type == 'OPTIX'
        sc.cycles.device = 'GPU'
        sc.cycles.denoiser = 'OPTIX'
    except (RuntimeError, TypeError) as e:
        print('bez OptiX:', e)
