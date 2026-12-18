# Diagnose your Windows

These commands are all built into Windows, and they detect whether your Windows installation has corrupted files or failing hardware. Run them in a terminal opened as administrator.


## System files

```
sfc /scannow
```

Checks Windows' own files and replaces any damaged or missing ones with a correct copy.


## Windows image

```
DISM /online /cleanup-image /checkhealth
DISM /online /cleanup-image /scanhealth
```

If the last one says "The component store is repairable", run:

```
DISM /online /cleanup-image /restorehealth
```

Checks the copy of Windows that `sfc` repairs files from: `/checkhealth` takes a quick look, `/scanhealth` a thorough one, and `/restorehealth` downloads healthy files from Windows Update to fix it. Run `sfc /scannow` again afterwards.


## Disk

```
chkdsk /r /f
```

Checks the drive for errors and damaged areas, fixes the errors and rescues what it can from the damaged areas. For the drive Windows runs from, it asks to run at the next restart.


## Memory

Press `Windows+R` and run `mdsched`.

Opens Windows Memory Diagnostic, which restarts the PC and tests the RAM for faults. The result shows once Windows starts again.
