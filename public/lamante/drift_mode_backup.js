/**
 * LAMANTE DRIFT MODE BACKUP
 * Saved so Drift Mode (including Car Torque, Reverse Drift, Back Smoke, and smooth 360° drift physics)
 * can be cleanly revived at any time.
 *
 * Files modified when Drift Mode is active:
 *   1. public/main.bundle.js
 *      - Car constructor: `_setupDriftSmoke` & `_updateDriftSmoke` (right after `this._attachRainbowWaveShader = attachRainbowWaveShader;`)
 *      - Car `dispose()`: dispose `this._driftSmokeMesh`
 *      - Car `update()`: compute `isDriftMode`, `isBackSmoke`, `isDriftingNow`, `forceDriftSkid`, and call `this._updateDriftSmoke(...)`
 *      - Lamante Settings menu: `Drift mode`, `Car torque`, `Reverse drift`, `Back smoke` UI rows + initial/restore/reset/apply handlers
 *      - Worker bridge: `lamanteDrift` object sent in `CreateCar` and `ControlCar`
 *   2. public/simulation_worker.bundle.js
 *      - `Ds` physics step function: drift friction slip, roll influence, torque boost, reverse drift, smooth yaw rate, corner carving, speed preservation
 *      - `CreateCar` & `ControlCar` message handlers: assign `l.lamanteDrift` / `r.model.lamanteDrift`
 */

export const DRIFT_MODE_BACKUP = {
  localStorageKeys: [
    "lamante_drift_mode",
    "lamante_car_torque",
    "lamante_reverse_drift",
    "lamante_back_smoke"
  ],

  mainBundle: {
    // 1. Insert right after `this._attachRainbowWaveShader = attachRainbowWaveShader;`
    carSetupDriftSmoke: `                    this._setupDriftSmoke = () => {
                        if (this._driftSmokeMesh) return;
                        const rendererObj = Nv(this, $g, "f");
                        if (!rendererObj || !rendererObj.scene) return;
                        if (!Pg._driftSmokeTex) {
                            const sc = document.createElement("canvas");
                            sc.width = 128;
                            sc.height = 128;
                            const sctx = sc.getContext("2d");
                            if (sctx) {
                                const rg = sctx.createRadialGradient(64, 64, 4, 64, 64, 60);
                                rg.addColorStop(0, "rgba(245,248,252,0.88)");
                                rg.addColorStop(0.32, "rgba(232,236,242,0.72)");
                                rg.addColorStop(0.65, "rgba(210,216,225,0.38)");
                                rg.addColorStop(0.88, "rgba(190,196,206,0.12)");
                                rg.addColorStop(1, "rgba(180,185,195,0)");
                                sctx.fillStyle = rg;
                                sctx.fillRect(0, 0, 128, 128);
                            }
                            const stex = new Cn(sc);
                            stex.needsUpdate = !0;
                            Pg._driftSmokeTex = stex;
                        }
                        const sGeom = new ca(1, 1);
                        sGeom.rotateX(Math.PI);
                        const sMat = new ar({
                            map: Pg._driftSmokeTex,
                            transparent: !0,
                            opacity: 0.52,
                            depthWrite: !1,
                            side: M,
                            color: 15921906
                        });
                        const maxClouds = 320;
                        const instMesh = new Sl(sGeom, sMat, maxClouds);
                        instMesh.frustumCulled = !1;
                        const zeroMat = (new ui).makeScale(0, 0, 0);
                        for (let k = 0; k < maxClouds; k++) instMesh.setMatrixAt(k, zeroMat);
                        instMesh.instanceMatrix.needsUpdate = !0;
                        rendererObj.scene.add(instMesh);
                        this._driftSmokeMesh = instMesh;
                        this._driftSmokeParticles = [];
                        this._driftSmokeZeroMat = zeroMat;
                        this._driftSmokeUpVec = new Un(0, 1, 0);
                        this._driftSmokeSpawnAcc = 0;
                    };
                    this._setupDriftSmoke();
                    this._updateDriftSmoke = (dt, isDrifting, wPos2, wPos3, carQuat) => {
                        if (!this._driftSmokeMesh) return;
                        const rendererObj = Nv(this, $g, "f");
                        const stepDt = dt > 0 ? Math.min(dt, 0.1) : 0;
                        const parts = this._driftSmokeParticles;
                        if (isDrifting && stepDt > 0) {
                            this._driftSmokeSpawnAcc = (this._driftSmokeSpawnAcc || 0) + stepDt;
                            const spawnInterval = 0.011;
                            const backDir = (new Un(0, 0, -1)).applyQuaternion(carQuat);
                            while (this._driftSmokeSpawnAcc >= spawnInterval) {
                                this._driftSmokeSpawnAcc -= spawnInterval;
                                const tires = [wPos2, wPos3];
                                for (let ti = 0; ti < 2; ti++) {
                                    const tp = tires[ti];
                                    if (!tp) continue;
                                    parts.push({
                                        x: tp.x + backDir.x * 0.25 + (Math.random() - 0.5) * 0.28,
                                        y: tp.y - 0.06 + Math.random() * 0.14,
                                        z: tp.z + backDir.z * 0.25 + (Math.random() - 0.5) * 0.28,
                                        vx: backDir.x * (1.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 1.3,
                                        vy: 0.55 + Math.random() * 0.75,
                                        vz: backDir.z * (1.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 1.3,
                                        rot: Math.random() * Math.PI * 2,
                                        vRot: (Math.random() - 0.5) * 2.4,
                                        age: 0,
                                        maxAge: 0.95 + Math.random() * 0.45,
                                        baseScale: 0.48 + Math.random() * 0.25
                                    });
                                }
                                if (parts.length > 320) parts.splice(0, parts.length - 320);
                            }
                        }
                        for (let k = parts.length - 1; k >= 0; k--) {
                            const p = parts[k];
                            p.age += stepDt;
                            if (p.age >= p.maxAge) {
                                parts.splice(k, 1);
                                continue;
                            }
                            p.vx *= Math.max(0, 1 - 1.8 * stepDt);
                            p.vz *= Math.max(0, 1 - 1.8 * stepDt);
                            p.vy += 0.35 * stepDt;
                            p.x += p.vx * stepDt;
                            p.y += p.vy * stepDt;
                            p.z += p.vz * stepDt;
                            p.rot += p.vRot * stepDt;
                        }
                        if (0 === parts.length) {
                            this._driftSmokeMesh.visible = !1;
                            return;
                        }
                        this._driftSmokeMesh.visible = !0;
                        const camPos = rendererObj && rendererObj.camera ? rendererObj.camera.position : new Un(0, 5, 5);
                        const count = this._driftSmokeMesh.count;
                        for (let k = 0; k < count; k++) {
                            if (k < parts.length) {
                                const p = parts[parts.length - 1 - k];
                                const lifeRatio = p.age / p.maxAge;
                                const grow = p.baseScale + 2.15 * Math.pow(lifeRatio, 0.65);
                                const fadeScale = lifeRatio > 0.72 ? (1 - (lifeRatio - 0.72) / 0.28) : 1;
                                const s = Math.max(0.01, grow * fadeScale);
                                const m = new ui;
                                m.lookAt(new Un(p.x, p.y, p.z), camPos, this._driftSmokeUpVec);
                                m.setPosition(p.x, p.y, p.z);
                                m.multiply((new ui).makeRotationZ(p.rot));
                                m.scale(new Un(s, s, s));
                                this._driftSmokeMesh.setMatrixAt(k, m);
                            } else {
                                this._driftSmokeMesh.setMatrixAt(k, this._driftSmokeZeroMat);
                            }
                        }
                        this._driftSmokeMesh.instanceMatrix.needsUpdate = !0;
                    };`,

    // 2. Insert in car `dispose()` right after `null === (e = Nv(this, mv, "f")) || void 0 === e || e.dispose(),`
    carDisposeDriftSmoke: `                this._driftSmokeMesh && (this._driftSmokeMesh.geometry.dispose(),
                this._driftSmokeMesh.material.dispose(),
                this._driftSmokeMesh.dispose && this._driftSmokeMesh.dispose(),
                Nv(this, $g, "f").scene.remove(this._driftSmokeMesh),
                this._driftSmokeMesh = null),`,

    // 3. Car `update()` drift detection, forced rear skidmarks, and drift smoke update
    carUpdateDrift: `                    const isPlayerCar = null != Nv(this, Xg, "f");
                    const isDriftMode = isPlayerCar && "true" === localStorage.getItem("lamante_drift_mode");
                    const isBackSmoke = isDriftMode && "true" === localStorage.getItem("lamante_back_smoke");
                    const totalStepDist = Math.hypot(forwardDeltaDist, lateralDeltaDist);
                    const slipRatio = totalStepDist > 1e-4 ? Math.abs(lateralDeltaDist) / totalStepDist : 0;
                    const speedKmh = Math.abs(this.getSpeedKmh());
                    const isMoving = speedKmh > 5 || totalStepDist > 0.003;
                    this._visualDriftYaw = 0;

                    // Inside wheel loop:
                    const isDriftingNow = isDriftMode && this.hasStarted() && (
                        (isMoving && (ctrls.left || ctrls.right || slipRatio > 0.09)) ||
                        ((ctrls.up || ctrls.down) && (ctrls.left || ctrls.right))
                    );
                    const forceDriftSkid = isDriftingNow && (2 === t || 3 === t) && r;
                    e > 0 && (null === (i = Nv(this, dv, "f")) || void 0 === i ? void 0 : i.getSettingBoolean(Jh.SkidmarksEnabled)) && t < Nv(this, uv, "f").length && ((r && o > .06 && d < .5 && 0 == Nv(this, fv, "f")[t]) || forceDriftSkid) && Nv(this, uv, "f")[t].spawn(s.x, s.y, s.z, a)

                    // After backfire update:
                    if (this._updateDriftSmoke) {
                        const wp = Nv(this, qg, "f").wheelPosition;
                        this._updateDriftSmoke(e, isBackSmoke && isDriftingNow, wp && wp[2], wp && wp[3], a);
                    }`,

    // 4. Lamante Settings state vars (right after `let pendingScreen43 = initialScreen43;`)
    settingsInitVars: `                const initialDriftMode = "true" === localStorage.getItem("lamante_drift_mode") ? "true" : "false";
                let pendingDriftMode = initialDriftMode;
                const rawTorque = parseFloat(localStorage.getItem("lamante_car_torque") || "2.5");
                const initialCarTorque = Number.isFinite(rawTorque) ? Math.min(6, Math.max(1, rawTorque)) : 2.5;
                let pendingCarTorque = initialCarTorque;
                const initialReverseDrift = "true" === localStorage.getItem("lamante_reverse_drift") ? "true" : "false";
                let pendingReverseDrift = initialReverseDrift;
                const initialBackSmoke = "false" === localStorage.getItem("lamante_back_smoke") ? "false" : "true";
                let pendingBackSmoke = initialBackSmoke;`,

    // 5. Lamante Settings UI rows (right after `containerEl.appendChild(srRow);`)
    settingsUiRows: `                const dmRow = document.createElement("div");
                dmRow.className = "setting";
                const dmLabelEl = document.createElement("p");
                dmLabelEl.textContent = "Drift mode";
                dmRow.appendChild(dmLabelEl);
                const dmBtnWrap = document.createElement("div");
                dmBtnWrap.className = "button-wrapper";
                dmRow.appendChild(dmBtnWrap);
                const dmOptBtns = [];

                const tqRow = document.createElement("div");
                tqRow.className = "setting";
                const rdRow = document.createElement("div");
                rdRow.className = "setting";
                const bsRow = document.createElement("div");
                bsRow.className = "setting";
                const syncDriftSubRows = val => {
                    const disp = "true" === val ? "" : "none";
                    tqRow.style.display = disp;
                    rdRow.style.display = disp;
                    bsRow.style.display = disp;
                };
                syncDriftSubRows(pendingDriftMode);

                const updateDriftModeSelection = val => {
                    pendingDriftMode = val;
                    localStorage.setItem("lamante_drift_mode", val);
                    dmOptBtns.forEach((b => {
                        b.className = b.dataset.val === val ? "button selected" : "button";
                    }));
                    syncDriftSubRows(val);
                };
                [{ title: t.get("Off"), value: "false" }, { title: t.get("On"), value: "true" }].forEach(( ({ title: optTitle, value: optVal }) => {
                    const ob = document.createElement("button");
                    ob.dataset.val = optVal;
                    ob.className = optVal === pendingDriftMode ? "button selected" : "button";
                    ob.textContent = optTitle;
                    ob.addEventListener("click", ( () => {
                        n.playUIClick(),
                        updateDriftModeSelection(optVal);
                    }));
                    dmBtnWrap.appendChild(ob);
                    dmOptBtns.push(ob);
                }));
                containerEl.appendChild(dmRow);

                const tqLabelEl = document.createElement("p");
                tqLabelEl.textContent = "Car torque";
                tqRow.appendChild(tqLabelEl);
                const tqInput = document.createElement("input");
                tqInput.type = "range";
                tqInput.min = "20";
                tqInput.max = "120";
                tqInput.value = Math.round(20 * pendingCarTorque).toString();
                tqInput.addEventListener("input", ( () => {
                    pendingCarTorque = parseFloat(tqInput.value) / 20;
                    localStorage.setItem("lamante_car_torque", pendingCarTorque.toString());
                }));
                tqRow.appendChild(tqInput);
                containerEl.appendChild(tqRow);

                const rdLabelEl = document.createElement("p");
                rdLabelEl.textContent = "Reverse drift";
                rdRow.appendChild(rdLabelEl);
                const rdBtnWrap = document.createElement("div");
                rdBtnWrap.className = "button-wrapper";
                rdRow.appendChild(rdBtnWrap);
                const rdOptBtns = [];
                const updateReverseDriftSelection = val => {
                    pendingReverseDrift = val;
                    localStorage.setItem("lamante_reverse_drift", val);
                    rdOptBtns.forEach((b => {
                        b.className = b.dataset.val === val ? "button selected" : "button";
                    }));
                };
                [{ title: t.get("Off"), value: "false" }, { title: t.get("On"), value: "true" }].forEach(( ({ title: optTitle, value: optVal }) => {
                    const ob = document.createElement("button");
                    ob.dataset.val = optVal;
                    ob.className = optVal === pendingReverseDrift ? "button selected" : "button";
                    ob.textContent = optTitle;
                    ob.addEventListener("click", ( () => {
                        n.playUIClick(),
                        updateReverseDriftSelection(optVal);
                    }));
                    rdBtnWrap.appendChild(ob);
                    rdOptBtns.push(ob);
                }));
                containerEl.appendChild(rdRow);

                const bsLabelEl = document.createElement("p");
                bsLabelEl.textContent = "Back smoke";
                bsRow.appendChild(bsLabelEl);
                const bsBtnWrap = document.createElement("div");
                bsBtnWrap.className = "button-wrapper";
                bsRow.appendChild(bsBtnWrap);
                const bsOptBtns = [];
                const updateBackSmokeSelection = val => {
                    pendingBackSmoke = val;
                    localStorage.setItem("lamante_back_smoke", val);
                    bsOptBtns.forEach((b => {
                        b.className = b.dataset.val === val ? "button selected" : "button";
                    }));
                };
                [{ title: t.get("Off"), value: "false" }, { title: t.get("On"), value: "true" }].forEach(( ({ title: optTitle, value: optVal }) => {
                    const ob = document.createElement("button");
                    ob.dataset.val = optVal;
                    ob.className = optVal === pendingBackSmoke ? "button selected" : "button";
                    ob.textContent = optTitle;
                    ob.addEventListener("click", ( () => {
                        n.playUIClick(),
                        updateBackSmokeSelection(optVal);
                    }));
                    bsBtnWrap.appendChild(ob);
                    bsOptBtns.push(ob);
                }));
                containerEl.appendChild(bsRow);`,

    // 6. Lamante Settings restore / reset / apply lines
    settingsHandlers: {
      restore: `                    localStorage.setItem("lamante_drift_mode", initialDriftMode);
                    localStorage.setItem("lamante_car_torque", initialCarTorque.toString());
                    localStorage.setItem("lamante_reverse_drift", initialReverseDrift);
                    localStorage.setItem("lamante_back_smoke", initialBackSmoke);`,
      reset: `                    updateDriftModeSelection("false"),
                    pendingCarTorque = 2.5,
                    tqInput.value = "50",
                    localStorage.setItem("lamante_car_torque", "2.5"),
                    updateReverseDriftSelection("false"),
                    updateBackSmokeSelection("false"),`,
      apply: `                    localStorage.setItem("lamante_drift_mode", pendingDriftMode),
                    localStorage.setItem("lamante_car_torque", pendingCarTorque.toString()),
                    localStorage.setItem("lamante_reverse_drift", pendingReverseDrift),
                    localStorage.setItem("lamante_back_smoke", pendingBackSmoke),`
    },

    // 7. Worker bridge `createCar` & `controlCar` payloads
    workerBridgeCreateCar: `                    lamanteDrift: null == r ? {
                        driftMode: "true" === localStorage.getItem("lamante_drift_mode"),
                        carTorque: parseFloat(localStorage.getItem("lamante_car_torque") || "2.5"),
                        reverseDrift: "true" === localStorage.getItem("lamante_reverse_drift")
                    } : null`,
    workerBridgeControlCar: `                    lamanteDrift: {
                        driftMode: "true" === localStorage.getItem("lamante_drift_mode"),
                        carTorque: parseFloat(localStorage.getItem("lamante_car_torque") || "2.5"),
                        reverseDrift: "true" === localStorage.getItem("lamante_reverse_drift")
                    }`
  },

  simulationWorker: {
    // 1. Complete `Ds` function with smooth drift & reverse drift physics
    DsFunction: `Ds=function(t,e){var n;Ns(this,Ms,!1,"f");let i=!1,r=!1,a=!1,o=!1;if(Rs(this,xs,"f")&&(Rs(this,ys,"f")||(({up:i,right:r,down:a,left:o}=null!==(n=null==e?void 0:e.getControls(Rs(this,ds,"f").currentFrame))&&void 0!==n?n:{up:!1,right:!1,down:!1,left:!1}),Rs(this,vs,"f").recordFrame(Rs(this,ds,"f").currentFrame,{up:i,right:r,down:a,left:o}),Rs(this,ws,"f").increment()),Rs(this,Ss,"f").increment()),this.lamanteDrift){const ld=this.lamanteDrift,isDrift=!!ld.driftMode,isRevDrift=isDrift&&!!ld.reverseDrift,veh=Rs(this,us,"f"),rb=Rs(this,fs,"f");if(veh&&rb){const fFront=isDrift?(isRevDrift?1.65:2.35):3,fRear=isDrift?(isRevDrift?.48:1.05):3,roll=isDrift?.08:.75;for(let w=0;w<4;w++){const wi=veh.getWheelInfo(w);wi.set_m_frictionSlip(w<2?fFront:fRear),wi.set_m_rollInfluence(roll)}rb.setDamping(isRevDrift?0:(isDrift?.035:.1),isDrift?.28:.1)}}const ldCfg=this.lamanteDrift||{driftMode:!1,carTorque:1,reverseDrift:!1},isDriftMode=!!ldCfg.driftMode,carTorqueVal=isDriftMode?Math.max(1,Number(ldCfg.carTorque)||2.5):1,isRevDriftMode=isDriftMode&&!!ldCfg.reverseDrift,anyContact=this.getWheelInContact(0)||this.getWheelInContact(1)||this.getWheelInContact(2)||this.getWheelInContact(3),sPre=Rs(this,cs,"m",ks).call(this).applyQuaternion(this.getQuaternion().invert()),inReverseSlide=isRevDriftMode&&sPre.z<-2.2;if(i&&!Rs(this,ys,"f")&&Rs(this,xs,"f")){const dirSign=inReverseSlide?-1:1,ef=4e3*carTorqueVal*dirSign;isDriftMode?(Rs(this,us,"f").applyEngineForce(ef,0),Rs(this,us,"f").applyEngineForce(ef,1)):(Rs(this,us,"f").applyEngineForce(0,0),Rs(this,us,"f").applyEngineForce(0,1)),Rs(this,us,"f").applyEngineForce(ef,2),Rs(this,us,"f").applyEngineForce(ef,3);if(isDriftMode&&carTorqueVal>1&&anyContact){const fwd=Rs(this,cs,"m",Cs).call(this),impMag=2800*(carTorqueVal-1)*t*dirSign,imp=new Ammo.btVector3(fwd.x*impMag,fwd.y*impMag,fwd.z*impMag);Rs(this,fs,"f").applyCentralImpulse(imp),Ammo.destroy(imp)}}else Rs(this,us,"f").applyEngineForce(0,0),Rs(this,us,"f").applyEngineForce(0,1),Rs(this,us,"f").applyEngineForce(0,2),Rs(this,us,"f").applyEngineForce(0,3);if(a&&!Rs(this,ys,"f")&&Rs(this,xs,"f"))if(isRevDriftMode){Rs(this,us,"f").setBrake(0,0),Rs(this,us,"f").setBrake(0,1),Rs(this,us,"f").setBrake(0,2),Rs(this,us,"f").setBrake(0,3);if(sPre.z<=2.5){const revEf=-4500*Math.max(1.5,carTorqueVal);Rs(this,us,"f").applyEngineForce(revEf,0),Rs(this,us,"f").applyEngineForce(revEf,1),Rs(this,us,"f").applyEngineForce(revEf,2),Rs(this,us,"f").applyEngineForce(revEf,3);if(anyContact){const fwd=Rs(this,cs,"m",Cs).call(this),impMag=-2400*Math.max(1.5,carTorqueVal)*t,imp=new Ammo.btVector3(fwd.x*impMag,fwd.y*impMag,fwd.z*impMag);Rs(this,fs,"f").applyCentralImpulse(imp),Ammo.destroy(imp)}}else{this._forceReverseEntry=!0}}else if(this.getSpeedKmh()>1){const t=10;Rs(this,us,"f").setBrake(t,0),Rs(this,us,"f").setBrake(t,1),Rs(this,us,"f").setBrake(t,2),Rs(this,us,"f").setBrake(t,3),Ns(this,Ms,!0,"f")}else{const t=-1e3*carTorqueVal;Rs(this,us,"f").applyEngineForce(t,2),Rs(this,us,"f").applyEngineForce(t,3),Rs(this,us,"f").setBrake(0,0),Rs(this,us,"f").setBrake(0,1),Rs(this,us,"f").setBrake(0,2),Rs(this,us,"f").setBrake(0,3)}else this._forceReverseEntry=!1,Rs(this,us,"f").setBrake(0,0),Rs(this,us,"f").setBrake(0,1),Rs(this,us,"f").setBrake(0,2),Rs(this,us,"f").setBrake(0,3);const s=Rs(this,cs,"m",ks).call(this).applyQuaternion(this.getQuaternion().invert()),l=-new V(s.x,s.z).normalize().angle()+Math.PI/2;let c=Math.max(0,Math.min(1,this.getSpeedKmh()/30));this.getWheelInContact(0)||this.getWheelInContact(1)||(c=0);const h=144/Math.pow(46,1.55),d=Math.max(-h,Math.min(h,l*c)),baseU=144/Math.pow(Math.max(46,Math.abs(this.getSpeedKmh())),1.55),u=isDriftMode?Math.max(baseU,.40):baseU,steerRate=isDriftMode?6.5:10;Rs(this,xs,"f")&&(o&&!Rs(this,ys,"f")?Ns(this,_s,Math.min(Rs(this,_s,"f")+steerRate*t,1),"f"):r&&!Rs(this,ys,"f")?Ns(this,_s,Math.max(Rs(this,_s,"f")-steerRate*t,-1),"f"):Rs(this,_s,"f")>0?Ns(this,_s,Math.max(Rs(this,_s,"f")-8*t,0),"f"):Rs(this,_s,"f")<0&&Ns(this,_s,Math.min(Rs(this,_s,"f")+8*t,0),"f"));const f=Rs(this,_s,"f")*u;let m;if(isDriftMode)if(isRevDriftMode||s.z<1)m=f*(s.z<-1?-1:1);else if(o||r)m=f;else m=.38*d;else m=d<0&&f<0?Math.min(d,f):d>0&&f>0?Math.max(d,f):d+f;Rs(this,us,"f").setSteeringValue(m,0),Rs(this,us,"f").setSteeringValue(m,1);if(isDriftMode&&anyContact&&!Rs(this,ys,"f")&&Rs(this,xs,"f")){const rb=Rs(this,fs,"f"),wVel=Rs(this,cs,"m",ks).call(this),hSpd=Math.hypot(wVel.x,wVel.z),spdKmh=3.6*hSpd,steerInput=Rs(this,_s,"f"),steerDir=o?1:(r?-1:(this._forceReverseEntry?1:0));if(steerDir!==0&&spdKmh>4){const maxYaw=isRevDriftMode?2.35:1.85,targetYaw=(this._forceReverseEntry&&0===steerInput?1:steerInput||steerDir)*Math.min(maxYaw,.42+spdKmh/95),yawAlpha=1-Math.exp(-5.5*t);this._smoothYawRate=(this._smoothYawRate||0)+(targetYaw-(this._smoothYawRate||0))*yawAlpha;const angVel=rb.getAngularVelocity(),physAlpha=1-Math.exp(-7.5*t),blendedY=angVel.y()+(this._smoothYawRate-angVel.y())*physAlpha,newAng=new Ammo.btVector3(angVel.x()*.85,blendedY,angVel.z()*.85);rb.setAngularVelocity(newAng),Ammo.destroy(newAng)}else{this._smoothYawRate=(this._smoothYawRate||0)*Math.exp(-8*t);const angVel=rb.getAngularVelocity(),dampY=angVel.y()*Math.exp(-6.5*t),newAng=new Ammo.btVector3(angVel.x()*.9,dampY,angVel.z()*.9);rb.setAngularVelocity(newAng),Ammo.destroy(newAng)}if(hSpd>1.5){const fwd=Rs(this,cs,"m",Cs).call(this),fLen=Math.hypot(fwd.x,fwd.z)||1,fx=fwd.x/fLen,fz=fwd.z/fLen,vx=wVel.x/hSpd,vz=wVel.z/hSpd,dot=vx*fx+vz*fz,axisSign=isRevDriftMode&&dot<-.15?-1:1,tx=fx*axisSign,tz=fz*axisSign,carveRate=isRevDriftMode?(Math.abs(dot)<.35?1.1:2.6):3.4,carveAlpha=1-Math.exp(-carveRate*t);let nx=vx+(tx-vx)*carveAlpha,nz=vz+(tz-vz)*carveAlpha;const nLen=Math.hypot(nx,nz)||1;nx/=nLen,nz/=nLen;let targetSpd=hSpd;if(isRevDriftMode){if(i||a)this._driftPeakSpd=Math.max(this._driftPeakSpd||0,hSpd);else this._driftPeakSpd=Math.max(0,(this._driftPeakSpd||hSpd)*(1-.06*t));const isSliding=steerDir!==0||Math.abs(s.x)>1||Math.abs(dot)<.96;if(isSliding&&(this._driftPeakSpd||0)>hSpd)targetSpd=this._driftPeakSpd;else this._driftPeakSpd=hSpd}const newVel=new Ammo.btVector3(nx*targetSpd,wVel.y,nz*targetSpd);rb.setLinearVelocity(newVel),Ammo.destroy(newVel)}else this._driftPeakSpd=hSpd}}`,

    // 2. CreateCar assignment
    createCarHook: `l.lamanteDrift=t.data.lamanteDrift||null,`,

    // 3. ControlCar assignment
    controlCarHook: `,t.data.lamanteDrift&&(r.model.lamanteDrift=t.data.lamanteDrift)`
  }
};
