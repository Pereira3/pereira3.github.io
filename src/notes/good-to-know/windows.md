# Windows

## Install Windows without an account

At the step where the setup asks you to sign in to your account or connect to Wi-Fi, open a terminal with `Shift+F10` and run:

```
oobe\bypassnro
```

The setup restarts, and on the Wi-Fi screen you can skip linking an account by choosing **I don't have internet**.


## Remove the Windows account password

If you don't want a password on your Windows account, run this in Command Prompt or PowerShell opened as administrator, with your account's name in place of `<username>`:

```
net user <username> ""
```


## Microsoft Activation Scripts (MAS)

Open-source Windows (8.1, 10 and 11) and Office activator, featuring HWID, Ohook, TSforge and Online KMS activation methods, along with advanced troubleshooting.

Open PowerShell and paste this line:

```
irm https://get.activated.win | iex
```

Their website:
https://massgrave.dev


## Install Office without an account

https://massgrave.dev/office_c2r_links


## Debloat Windows

A good tool to debloat Windows:
https://christitus.com/windows-tool/


## Install multiple applications

There are tools that install many programs on your PC at once. The best known is Ninite:
https://ninite.com/

The tool from the Debloat Windows section (Chris Titus) can do it too.
